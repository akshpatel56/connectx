import json
import time
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.db.models import Count
from django.utils import timezone
from .models import (
    BlockedUser,
    Call,
    Conversation,
    ConversationMember,
    Message,
    User,
    get_or_create_direct_conversation,
)
from .serializers import CallSerializer, MessageSerializer

# Track active socket counts per user for multi-tab presence accuracy
ACTIVE_USER_CONNECTIONS: dict[int, int] = {}

# Hold active ringing offers briefly (45s) so reconnecting mobile tabs still ring
PENDING_CALL_OFFERS: dict[int, dict] = {}
PENDING_CALL_ICE: dict[int, list] = {}
PENDING_CALL_TTL_SECONDS = 45


class ConnectXConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return

        self.user = user
        self.user_group = f"user_{user.id}"
        self.presence_group = "connectx_presence"

        await self.channel_layer.group_add(self.user_group, self.channel_name)
        await self.channel_layer.group_add(self.presence_group, self.channel_name)
        await self.accept()

        count = ACTIVE_USER_CONNECTIONS.get(user.id, 0) + 1
        ACTIVE_USER_CONNECTIONS[user.id] = count
        if count == 1:
            await self.set_user_presence(user.id, True)
            await self.channel_layer.group_send(
                self.presence_group,
                {
                    "type": "presence_event",
                    "user_id": user.id,
                    "is_online": True,
                    "last_seen": timezone.now().isoformat(),
                },
            )

        # Only deliver pending ring offer when the user transitions from 0 -> 1 socket
        # (prevents duplicate offers when multiple tabs are open!)
        if count == 1:
            pending = PENDING_CALL_OFFERS.get(user.id)
            if pending:
                if time.monotonic() - pending.get("ts", 0) <= PENDING_CALL_TTL_SECONDS:
                    await self.send(text_data=json.dumps(pending["payload"]))
                    for cand_payload in PENDING_CALL_ICE.get(pending["payload"].get("call_id"), []):
                        await self.send(text_data=json.dumps(cand_payload))
                else:
                    PENDING_CALL_OFFERS.pop(user.id, None)
                    PENDING_CALL_ICE.pop(pending["payload"].get("call_id"), None)

    async def disconnect(self, close_code):
        user = getattr(self, "user", None)
        if not user:
            return

        await self.channel_layer.group_discard(self.user_group, self.channel_name)
        await self.channel_layer.group_discard(self.presence_group, self.channel_name)

        remaining = max(0, ACTIVE_USER_CONNECTIONS.get(user.id, 1) - 1)
        if remaining == 0:
            ACTIVE_USER_CONNECTIONS.pop(user.id, None)
            now = await self.set_user_presence(user.id, False)
            await self.channel_layer.group_send(
                self.presence_group,
                {
                    "type": "presence_event",
                    "user_id": user.id,
                    "is_online": False,
                    "last_seen": now,
                },
            )
        else:
            ACTIVE_USER_CONNECTIONS[user.id] = remaining

    async def receive(self, text_data=None, bytes_data=None):
        if not text_data:
            return
        try:
            data = json.loads(text_data)
        except json.JSONDecodeError:
            return

        event_type = data.get("type")

        if event_type == "chat.typing":
            await self.handle_typing(data)
        elif event_type == "chat.read":
            await self.handle_read(data)
        elif event_type == "chat.send":
            await self.handle_send_message(data)
        elif event_type in (
            "call.offer",
            "call.answer",
            "call.ice",
            "call.reject",
            "call.end",
            "call.busy",
        ):
            await self.handle_call_signal(event_type, data)
        elif event_type == "ping":
            await self.send(text_data=json.dumps({"type": "pong"}))

    async def handle_typing(self, data):
        conv_id = data.get("conversation_id")
        is_typing = bool(data.get("is_typing", False))
        other_ids, is_group = await self.get_other_member_ids(conv_id, self.user.id)
        if not other_ids:
            return
        if not is_group and await self.is_blocked(self.user.id, other_ids[0]):
            return
        for oid in other_ids:
            await self.channel_layer.group_send(
                f"user_{oid}",
                {
                    "type": "typing_event",
                    "conversation_id": conv_id,
                    "user_id": self.user.id,
                    "user_name": self.user.name,
                    "is_typing": is_typing,
                },
            )

    async def handle_read(self, data):
        conv_id = data.get("conversation_id")
        other_ids, updated_ids = await self.mark_conversation_read(conv_id, self.user.id)
        if other_ids and updated_ids:
            for oid in other_ids:
                await self.channel_layer.group_send(
                    f"user_{oid}",
                    {
                        "type": "read_event",
                        "conversation_id": conv_id,
                        "reader_id": self.user.id,
                        "message_ids": updated_ids,
                    },
                )

    async def handle_send_message(self, data):
        conv_id = data.get("conversation_id")
        content = (data.get("content") or "").strip()
        reply_to_id = data.get("reply_to_id")
        client_temp_id = data.get("client_temp_id")
        if not conv_id or not content:
            return

        result = await self.create_text_message(
            conv_id, self.user.id, content, reply_to_id
        )
        if "error" in result:
            await self.send(
                text_data=json.dumps({"type": "error", "message": result["error"]})
            )
            return

        payload = {
            "type": "message_event",
            "message": result["message"],
            "client_temp_id": client_temp_id,
        }
        for uid in result["member_ids"]:
            await self.channel_layer.group_send(f"user_{uid}", payload)

    async def handle_call_signal(self, event_type, data):
        target_id = data.get("target_user_id")
        call_id = data.get("call_id")
        if not target_id:
            return
        try:
            target_id = int(target_id)
        except (TypeError, ValueError):
            return

        if event_type == "call.offer":
            call_type = "video" if data.get("call_type") == "video" else "audio"
            if await self.is_blocked(self.user.id, target_id):
                await self.send(
                    text_data=json.dumps(
                        {
                            "type": "call.blocked",
                            "message": "Cannot call this user because one of you has blocked the other.",
                        }
                    )
                )
                return

            call_data, call_msg, member_ids = await self.create_call_record(
                self.user.id, target_id, call_type
            )
            if not call_data:
                return
            call_id = call_data["id"]

            await self.send(
                text_data=json.dumps(
                    {
                        "type": "call.created",
                        "call": call_data,
                    }
                )
            )

            if call_msg:
                for uid in member_ids:
                    await self.channel_layer.group_send(
                        f"user_{uid}",
                        {
                            "type": "message_event",
                            "message": call_msg,
                        },
                    )

            offer_payload = {
                "type": "call.offer",
                "call_id": call_id,
                "call_type": call_type,
                "call": call_data,
                "from_user": call_data["caller"],
                "sdp": data.get("sdp"),
            }

            # Store pending offer for 45s so even if recipient's phone/tab is reconnecting, it STILL rings!
            PENDING_CALL_OFFERS[target_id] = {
                "ts": time.monotonic(),
                "call_id": call_id,
                "payload": offer_payload,
            }
            PENDING_CALL_ICE[call_id] = []

            # Always send call.offer immediately (never abort early with "User is offline")
            await self.channel_layer.group_send(
                f"user_{target_id}",
                {
                    "type": "call_signal_event",
                    "payload": offer_payload,
                },
            )
            return

        if event_type == "call.ice" and call_id is not None:
            try:
                call_id = int(call_id)
            except (TypeError, ValueError):
                pass
            ice_payload = {
                "type": event_type,
                "call_id": call_id,
                "from_user_id": self.user.id,
                "sdp": data.get("sdp"),
                "candidate": data.get("candidate"),
                "reason": data.get("reason"),
            }
            if call_id in PENDING_CALL_ICE and len(PENDING_CALL_ICE[call_id]) < 100:
                PENDING_CALL_ICE[call_id].append(ice_payload)
            await self.channel_layer.group_send(
                f"user_{target_id}",
                {"type": "call_signal_event", "payload": ice_payload},
            )
            return

        # Guard against stale busy/reject overriding an already-accepted live call
        if event_type in ("call.busy", "call.reject") and call_id:
            if await self.is_call_answered(call_id):
                return

        # Clear pending ring offer on answer / reject / busy / end
        if event_type in ("call.answer", "call.reject", "call.busy", "call.end"):
            for uid in (self.user.id, target_id):
                pend = PENDING_CALL_OFFERS.get(uid)
                if pend and (not call_id or pend.get("call_id") == call_id):
                    PENDING_CALL_OFFERS.pop(uid, None)
            if call_id:
                PENDING_CALL_ICE.pop(call_id, None)

        updated_msg = None
        m_ids = []
        if event_type == "call.answer" and call_id:
            updated_msg, m_ids = await self.update_call_status(call_id, "accepted")
        elif event_type == "call.reject" and call_id:
            updated_msg, m_ids = await self.update_call_status(call_id, "rejected")
        elif event_type == "call.busy" and call_id:
            updated_msg, m_ids = await self.update_call_status(call_id, "busy")
        elif event_type == "call.end" and call_id:
            reason = data.get("reason")
            status = "missed" if reason == "cancelled" else "ended"
            updated_msg, m_ids = await self.update_call_status(call_id, status)

        if updated_msg:
            for uid in m_ids:
                await self.channel_layer.group_send(
                    f"user_{uid}",
                    {"type": "message_updated_event", "message": updated_msg},
                )

        await self.channel_layer.group_send(
            f"user_{target_id}",
            {
                "type": "call_signal_event",
                "payload": {
                    "type": event_type,
                    "call_id": call_id,
                    "from_user_id": self.user.id,
                    "sdp": data.get("sdp"),
                    "candidate": data.get("candidate"),
                    "reason": data.get("reason"),
                },
            },
        )

    # --- Group event dispatchers ---
    async def presence_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "user.presence",
                    "user_id": event["user_id"],
                    "is_online": event["is_online"],
                    "last_seen": event["last_seen"],
                }
            )
        )

    async def typing_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "chat.typing",
                    "conversation_id": event["conversation_id"],
                    "user_id": event["user_id"],
                    "user_name": event.get("user_name"),
                    "is_typing": event["is_typing"],
                }
            )
        )

    async def read_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "chat.read",
                    "conversation_id": event["conversation_id"],
                    "reader_id": event["reader_id"],
                    "message_ids": event["message_ids"],
                }
            )
        )

    async def message_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "chat.message",
                    "message": event["message"],
                    "client_temp_id": event.get("client_temp_id"),
                }
            )
        )

    async def message_updated_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "chat.updated",
                    "message": event["message"],
                }
            )
        )

    async def message_deleted_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "chat.deleted",
                    "conversation_id": event["conversation_id"],
                    "message_id": event["message_id"],
                }
            )
        )

    async def reaction_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "chat.reaction",
                    "conversation_id": event["conversation_id"],
                    "message_id": event["message_id"],
                    "reactions": event["reactions"],
                }
            )
        )

    async def conversation_updated_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "conversation.updated",
                    "conversation_id": event.get("conversation_id"),
                }
            )
        )

    async def conversation_cleared_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "chat.cleared",
                    "conversation_id": event["conversation_id"],
                }
            )
        )

    async def conversation_deleted_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "conversation.deleted",
                    "conversation_id": event["conversation_id"],
                }
            )
        )

    async def block_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "user.block",
                    "blocker_id": event["blocker_id"],
                    "blocked_id": event["blocked_id"],
                    "is_blocked": event["is_blocked"],
                }
            )
        )

    async def call_signal_event(self, event):
        await self.send(text_data=json.dumps(event["payload"]))

    # --- Database helpers ---
    @database_sync_to_async
    def set_user_presence(self, user_id: int, is_online: bool) -> str:
        now = timezone.now()
        User.objects.filter(id=user_id).update(is_online=is_online, last_seen=now)
        return now.isoformat()

    @database_sync_to_async
    def get_other_member_ids(self, conv_id, my_id):
        if not conv_id:
            return [], False
        conv = Conversation.objects.filter(id=conv_id).first()
        if not conv:
            return [], False
        if not ConversationMember.objects.filter(
            conversation_id=conv_id, user_id=my_id
        ).exists():
            return [], False
        others = list(
            ConversationMember.objects.filter(conversation_id=conv_id)
            .exclude(user_id=my_id)
            .values_list("user_id", flat=True)
        )
        return others, conv.is_group

    @database_sync_to_async
    def is_blocked(self, user_a_id: int, user_b_id: int) -> bool:
        return BlockedUser.objects.filter(
            blocker_id=user_a_id, blocked_id=user_b_id
        ).exists() or BlockedUser.objects.filter(
            blocker_id=user_b_id, blocked_id=user_a_id
        ).exists()

    @database_sync_to_async
    def mark_conversation_read(self, conv_id, my_id):
        if not conv_id:
            return [], []
        if not ConversationMember.objects.filter(
            conversation_id=conv_id, user_id=my_id
        ).exists():
            return [], []
        other_ids = list(
            ConversationMember.objects.filter(conversation_id=conv_id)
            .exclude(user_id=my_id)
            .values_list("user_id", flat=True)
        )
        unread_qs = Message.objects.filter(
            conversation_id=conv_id, is_read=False
        ).exclude(sender_id=my_id)
        updated_ids = list(unread_qs.values_list("id", flat=True))
        if updated_ids:
            unread_qs.update(is_read=True)
        return other_ids, updated_ids

    @database_sync_to_async
    def create_text_message(self, conv_id, sender_id, content, reply_to_id=None):
        conv = Conversation.objects.filter(id=conv_id).first()
        if not conv or not ConversationMember.objects.filter(
            conversation_id=conv_id, user_id=sender_id
        ).exists():
            return {"error": "You are not a member of this conversation."}

        member_ids = list(
            ConversationMember.objects.filter(conversation_id=conv_id).values_list(
                "user_id", flat=True
            )
        )
        if not conv.is_group:
            other_id = next((uid for uid in member_ids if uid != sender_id), None)
            if other_id and (
                BlockedUser.objects.filter(blocker_id=sender_id, blocked_id=other_id).exists()
                or BlockedUser.objects.filter(blocker_id=other_id, blocked_id=sender_id).exists()
            ):
                return {"error": "Cannot send messages while a block is active."}

        reply_obj = None
        if reply_to_id:
            reply_obj = Message.objects.filter(
                id=reply_to_id, conversation_id=conv_id
            ).first()

        msg = Message.objects.create(
            conversation_id=conv_id,
            sender_id=sender_id,
            content=content,
            media_type="text",
            reply_to=reply_obj,
        )
        conv.updated_at = timezone.now()
        conv.save(update_fields=["updated_at"])
        msg = (
            Message.objects.select_related("sender", "reply_to__sender", "call__caller", "call__receiver")
            .prefetch_related("reactions__user")
            .get(id=msg.id)
        )
        return {"message": MessageSerializer(msg).data, "member_ids": member_ids}

    @database_sync_to_async
    def create_call_record(self, caller_id: int, receiver_id: int, call_type: str = "audio"):
        if not User.objects.filter(id=receiver_id).exists():
            return None, None, []
        call = Call.objects.create(
            caller_id=caller_id,
            receiver_id=receiver_id,
            call_type=call_type,
            status="ringing",
        )
        call = Call.objects.select_related("caller", "receiver").get(id=call.id)

        # Find or create the single 1:1 conversation so all chats & call bubbles stay together
        conv, _ = get_or_create_direct_conversation(caller_id, receiver_id)

        label = "Video call" if call_type == "video" else "Voice call"
        msg = Message.objects.create(
            conversation=conv,
            sender_id=caller_id,
            content=label,
            media_type="call",
            call=call,
        )
        conv.updated_at = timezone.now()
        conv.save(update_fields=["updated_at"])
        msg = (
            Message.objects.select_related("sender", "reply_to__sender", "call__caller", "call__receiver")
            .prefetch_related("reactions__user")
            .get(id=msg.id)
        )
        return CallSerializer(call).data, MessageSerializer(msg).data, [caller_id, receiver_id]

    @database_sync_to_async
    def is_call_answered(self, call_id) -> bool:
        return Call.objects.filter(id=call_id, answered_at__isnull=False).exists()

    @database_sync_to_async
    def update_call_status(self, call_id, status: str):
        call = Call.objects.filter(id=call_id).first()
        if not call:
            return None, []
        now = timezone.now()
        if status == "accepted":
            call.status = "accepted"
            call.answered_at = now
            call.save(update_fields=["status", "answered_at"])
        elif status in ("rejected", "busy"):
            if call.answered_at is None:
                call.status = status
                call.ended_at = now
                call.save(update_fields=["status", "ended_at"])
        elif status == "missed":
            if call.answered_at is None:
                call.status = "missed"
                call.ended_at = now
                call.save(update_fields=["status", "ended_at"])
        elif status == "ended":
            call.status = "ended" if call.answered_at else "missed"
            call.ended_at = now
            call.save(update_fields=["status", "ended_at"])

        msg = (
            Message.objects.filter(call_id=call.id)
            .select_related("sender", "reply_to__sender", "call__caller", "call__receiver")
            .prefetch_related("reactions__user")
            .first()
        )
        if not msg:
            return None, []
        return MessageSerializer(msg).data, [call.caller_id, call.receiver_id]
