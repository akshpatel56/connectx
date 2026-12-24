import json
import secrets
import urllib.parse
import urllib.request
from datetime import timedelta
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth.hashers import check_password, make_password
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import (
    BlockedUser,
    Call,
    Conversation,
    ConversationMember,
    HiddenMessage,
    Message,
    MessageReaction,
    PhoneOTP,
    SavedContact,
    StarredMessage,
    StatusUpdate,
    StatusView,
    User,
    get_or_create_direct_conversation,
    normalize_phone,
)
from .sms import send_sms_otp
from .serializers import (
    BlockedUserSerializer,
    CallSerializer,
    ConversationSerializer,
    LoginSerializer,
    MessageReactionSerializer,
    MessageSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    SavedContactSerializer,
    StatusUpdateSerializer,
    UserPublicSerializer,
    is_blocked_either_way,
)


def _issue_tokens(user: User):
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


def _broadcast(group: str, event: dict):
    layer = get_channel_layer()
    if layer is not None:
        async_to_sync(layer.group_send)(group, event)


def _broadcast_to_conv_members(conv_id: int, event: dict):
    member_ids = ConversationMember.objects.filter(conversation_id=conv_id).values_list(
        "user_id", flat=True
    )
    for uid in member_ids:
        _broadcast(f"user_{uid}", event)


def _serialize_message_full(msg_id: int, request=None):
    msg = (
        Message.objects.select_related(
            "sender", "reply_to__sender", "call__caller", "call__receiver"
        )
        .prefetch_related("reactions__user")
        .get(id=msg_id)
    )
    return MessageSerializer(msg, context={"request": request}).data


class SendOTPView(APIView):
    """WhatsApp-style step 1: send a 6-digit OTP to the entered mobile number."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        raw_phone = (request.data.get("phone") or "").strip()
        phone = normalize_phone(raw_phone)
        digits = "".join(ch for ch in phone if ch.isdigit())
        if len(digits) < 7 or len(digits) > 15:
            return Response(
                {"detail": "Please enter a valid mobile number (7–15 digits)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Match existing user format (exact or last 10 digits)
        existing_user = User.objects.filter(phone=phone).first()
        if not existing_user and len(digits) >= 10:
            existing_user = User.objects.filter(phone__endswith=digits[-10:]).first()
        canonical_phone = existing_user.phone if existing_user else phone

        # Gentle resend cooldown (20s)
        recent = PhoneOTP.objects.filter(
            phone=canonical_phone,
            created_at__gte=timezone.now() - timedelta(seconds=20),
        ).first()
        if recent:
            wait = max(1, int(20 - (timezone.now() - recent.created_at).total_seconds()))
            return Response(
                {"detail": f"Please wait {wait}s before requesting another OTP."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        # Invalidate older unused OTPs for this phone
        PhoneOTP.objects.filter(phone=canonical_phone, is_used=False).update(is_used=True)

        code = f"{secrets.randbelow(900000) + 100000}"
        PhoneOTP.objects.create(
            phone=canonical_phone,
            code_hash=make_password(code),
            expires_at=timezone.now() + timedelta(minutes=5),
        )

        sms_sent, provider = send_sms_otp(canonical_phone, code)
        payload = {
            "phone": canonical_phone,
            "is_existing_user": bool(existing_user),
            "sms_sent": sms_sent,
            "provider": provider,
            "expires_in": 300,
        }
        # When no real SMS gateway key is configured yet, return demo_otp so users can still verify & test!
        if not sms_sent:
            payload["demo_otp"] = code
        return Response(payload)


class VerifyOTPView(APIView):
    """WhatsApp-style step 2: verify 6-digit OTP and sign in (or auto-create account)."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        raw_phone = (request.data.get("phone") or "").strip()
        otp_code = "".join(ch for ch in str(request.data.get("otp") or "") if ch.isdigit())
        phone = normalize_phone(raw_phone)
        digits = "".join(ch for ch in phone if ch.isdigit())

        if len(otp_code) != 6:
            return Response(
                {"detail": "Please enter the 6-digit OTP code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_user = User.objects.filter(phone=phone).first()
        if not existing_user and len(digits) >= 10:
            existing_user = User.objects.filter(phone__endswith=digits[-10:]).first()
        canonical_phone = existing_user.phone if existing_user else phone

        otp_entry = (
            PhoneOTP.objects.filter(phone=canonical_phone, is_used=False)
            .order_by("-created_at")
            .first()
        )
        if not otp_entry:
            return Response(
                {"detail": "No active OTP found. Please request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if otp_entry.expires_at < timezone.now():
            otp_entry.is_used = True
            otp_entry.save(update_fields=["is_used"])
            return Response(
                {"detail": "This OTP has expired. Please request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if otp_entry.attempts >= 5:
            otp_entry.is_used = True
            otp_entry.save(update_fields=["is_used"])
            return Response(
                {"detail": "Too many wrong attempts. Please request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not check_password(otp_code, otp_entry.code_hash):
            otp_entry.attempts += 1
            otp_entry.save(update_fields=["attempts"])
            remaining = max(0, 5 - otp_entry.attempts)
            return Response(
                {"detail": f"Invalid OTP code. {remaining} attempts remaining."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp_entry.is_used = True
        otp_entry.save(update_fields=["is_used"])

        is_new_user = False
        if existing_user:
            user = existing_user
            if not user.is_active:
                return Response(
                    {"detail": "This account has been disabled."},
                    status=status.HTTP_403_FORBIDDEN,
                )
        else:
            is_new_user = True
            default_name = f"User {digits[-4:]}" if len(digits) >= 4 else "ConnectX User"
            user = User.objects.create_user(phone=canonical_phone, name=default_name, password=None)

        user.is_online = True
        user.last_seen = timezone.now()
        user.save(update_fields=["is_online", "last_seen"])
        tokens = _issue_tokens(user)

        return Response(
            {
                "is_new_user": is_new_user,
                "user": UserPublicSerializer(user, context={"request": request}).data,
                "tokens": tokens,
            },
            status=status.HTTP_201_CREATED if is_new_user else status.HTTP_200_OK,
        )


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        tokens = _issue_tokens(user)
        return Response(
            {
                "user": UserPublicSerializer(user, context={"request": request}).data,
                "tokens": tokens,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        user.is_online = True
        user.last_seen = timezone.now()
        user.save(update_fields=["is_online", "last_seen"])
        tokens = _issue_tokens(user)
        return Response(
            {
                "user": UserPublicSerializer(user, context={"request": request}).data,
                "tokens": tokens,
            }
        )


class MeView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        return Response(UserPublicSerializer(request.user, context={"request": request}).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserPublicSerializer(user, context={"request": request}).data)

    def delete(self, request):
        """Permanently delete the authenticated user's own account."""
        password = request.data.get("password") or ""
        if request.user.has_usable_password():
            if not request.user.check_password(password):
                return Response(
                    {"detail": "Incorrect password. Account was not deleted."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        user = request.user
        if user.profile_image:
            user.profile_image.delete(save=False)
        user.delete()
        return Response({"deleted": True})


class ChangePasswordView(APIView):
    def post(self, request):
        old_password = request.data.get("old_password") or ""
        new_password = request.data.get("new_password") or ""
        if not request.user.check_password(old_password):
            return Response(
                {"detail": "Current password is incorrect."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(new_password) < 6:
            return Response(
                {"detail": "New password must be at least 6 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.set_password(new_password)
        request.user.save()
        return Response({"changed": True})


class SavedContactsView(APIView):
    """Private WhatsApp-style contact book: users only see contacts they explicitly saved."""

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        qs = (
            SavedContact.objects.filter(owner=request.user, contact_user__is_active=True)
            .select_related("contact_user")
        )
        if q:
            digits = "".join(ch for ch in q if ch.isdigit())
            filters = (
                Q(nickname__icontains=q)
                | Q(contact_user__name__icontains=q)
                | Q(contact_user__phone__icontains=q)
            )
            if len(digits) >= 3:
                filters |= Q(contact_user__phone__icontains=digits)
            qs = qs.filter(filters)

        qs = qs.order_by("-contact_user__is_online", "nickname", "contact_user__name")
        blocked_ids = set(
            BlockedUser.objects.filter(blocker=request.user).values_list("blocked_id", flat=True)
        )
        data = SavedContactSerializer(qs, many=True, context={"request": request}).data
        for item in data:
            item["is_blocked"] = item["user"]["id"] in blocked_ids
            # Expose display_name convenience on nested user object too
            if item.get("display_name"):
                item["user"]["saved_name"] = item["display_name"]
        return Response(data)

    def post(self, request):
        raw_phone = (request.data.get("phone") or "").strip()
        nickname = (request.data.get("nickname") or "").strip()[:120]
        if not raw_phone:
            return Response(
                {"detail": "Enter a mobile number to save."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        norm = normalize_phone(raw_phone)
        digits = "".join(ch for ch in norm if ch.isdigit())
        if len(digits) < 7 or len(digits) > 15:
            return Response(
                {"detail": "Enter a valid mobile number (7–15 digits)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target = User.objects.filter(phone=norm, is_active=True).first()
        if not target and len(digits) >= 10:
            target = User.objects.filter(phone__endswith=digits[-10:], is_active=True).first()

        if not target:
            return Response(
                {"detail": "This mobile number is not registered on ConnectX yet."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if target.id == request.user.id:
            return Response(
                {"detail": "You cannot save your own mobile number."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        entry, created = SavedContact.objects.get_or_create(
            owner=request.user,
            contact_user=target,
            defaults={"nickname": nickname},
        )
        if not created and nickname:
            entry.nickname = nickname
            entry.save(update_fields=["nickname"])

        data = SavedContactSerializer(entry, context={"request": request}).data
        return Response(
            data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def patch(self, request, user_id):
        entry = get_object_or_404(
            SavedContact, owner=request.user, contact_user_id=user_id
        )
        entry.nickname = (request.data.get("nickname") or "").strip()[:120]
        entry.save(update_fields=["nickname"])
        return Response(SavedContactSerializer(entry, context={"request": request}).data)

    def delete(self, request, user_id):
        SavedContact.objects.filter(owner=request.user, contact_user_id=user_id).delete()
        return Response({"removed": True, "user_id": int(user_id)})


class UserDirectoryView(APIView):
    """Privacy-first lookup: returns ONLY the user's own saved contacts (no public directory)."""

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        saved_ids = SavedContact.objects.filter(owner=request.user).values_list(
            "contact_user_id", flat=True
        )
        qs = User.objects.filter(id__in=saved_ids, is_active=True)
        if q:
            digits = "".join(ch for ch in q if ch.isdigit())
            filters = Q(name__icontains=q) | Q(phone__icontains=q)
            if len(digits) >= 4:
                filters |= Q(phone__icontains=digits)
            qs = qs.filter(filters)

        qs = qs.order_by("-is_online", "name")[:50]
        blocked_ids = set(
            BlockedUser.objects.filter(blocker=request.user).values_list("blocked_id", flat=True)
        )
        data = UserPublicSerializer(qs, many=True, context={"request": request}).data
        for item in data:
            item["is_blocked"] = item["id"] in blocked_ids
        return Response(data)


class ConversationListCreateView(APIView):
    def get(self, request):
        convs = (
            Conversation.objects.filter(memberships__user=request.user)
            .distinct()
            .prefetch_related("memberships__user", "messages__sender")
            .order_by("-updated_at")
        )
        serializer = ConversationSerializer(convs, many=True, context={"request": request})
        return Response(serializer.data)

    def post(self, request):
        """Find or create a 1-on-1 conversation by user_id or phone."""
        target_id = request.data.get("user_id")
        phone = request.data.get("phone")

        target = None
        if target_id:
            target = get_object_or_404(User, id=target_id, is_active=True)
        elif phone:
            norm = normalize_phone(phone)
            digits = "".join(ch for ch in norm if ch.isdigit())
            target = User.objects.filter(phone=norm).first()
            if not target and len(digits) >= 10:
                target = User.objects.filter(phone__endswith=digits[-10:]).first()
            if not target:
                return Response(
                    {"detail": "No registered ConnectX user found with that mobile number."},
                    status=status.HTTP_404_NOT_FOUND,
                )
        else:
            return Response(
                {"detail": "Provide either user_id or phone."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if target.id == request.user.id:
            return Response(
                {"detail": "You cannot start a conversation with yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing, created = get_or_create_direct_conversation(request.user.id, target.id)

        serializer = ConversationSerializer(existing, context={"request": request})
        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class GroupCreateView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        name = (request.data.get("name") or "").strip()
        description = (request.data.get("description") or "").strip()
        group_image = request.FILES.get("group_image")
        raw_ids = request.data.get("member_ids", [])

        if isinstance(raw_ids, str):
            try:
                raw_ids = json.loads(raw_ids)
            except json.JSONDecodeError:
                raw_ids = [x.strip() for x in raw_ids.split(",") if x.strip()]

        if not name:
            return Response(
                {"detail": "Group name is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            member_ids = {int(x) for x in raw_ids if int(x) != request.user.id}
        except (TypeError, ValueError):
            return Response(
                {"detail": "Invalid member list."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        users = list(User.objects.filter(id__in=member_ids, is_active=True))
        if not users:
            return Response(
                {"detail": "Select at least one member to create a group."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        group = Conversation.objects.create(
            is_group=True,
            name=name,
            description=description,
            group_image=group_image,
            created_by=request.user,
        )
        ConversationMember.objects.create(
            conversation=group, user=request.user, role="admin"
        )
        for u in users:
            ConversationMember.objects.create(
                conversation=group, user=u, role="member"
            )

        # Welcome message inside the group
        Message.objects.create(
            conversation=group,
            sender=request.user,
            content=f'Created group "{group.name}"',
            media_type="text",
        )

        _broadcast_to_conv_members(
            group.id,
            {"type": "conversation_updated_event", "conversation_id": group.id},
        )
        return Response(
            ConversationSerializer(group, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class ConversationDetailView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_conv(self, conv_id, user):
        conv = get_object_or_404(Conversation, id=conv_id)
        membership = ConversationMember.objects.filter(
            conversation=conv, user=user
        ).first()
        return conv, membership

    def get(self, request, conv_id):
        conv, membership = self._get_conv(conv_id, request.user)
        if not membership:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        return Response(ConversationSerializer(conv, context={"request": request}).data)

    def patch(self, request, conv_id):
        conv, membership = self._get_conv(conv_id, request.user)
        if not membership or not conv.is_group:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if membership.role != "admin":
            return Response(
                {"detail": "Only group admins can update group info."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if "name" in request.data and (request.data.get("name") or "").strip():
            conv.name = request.data.get("name").strip()[:120]
        if "description" in request.data:
            conv.description = (request.data.get("description") or "").strip()[:280]
        if "group_image" in request.FILES:
            conv.group_image = request.FILES["group_image"]
        conv.save()
        _broadcast_to_conv_members(
            conv.id,
            {"type": "conversation_updated_event", "conversation_id": conv.id},
        )
        return Response(ConversationSerializer(conv, context={"request": request}).data)

    def delete(self, request, conv_id):
        """Delete an entire chat (any member for 1:1, admin for groups) in real time."""
        conv, membership = self._get_conv(conv_id, request.user)
        if not membership:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if conv.is_group and membership.role != "admin":
            return Response(
                {"detail": "Only group admins can delete this group."},
                status=status.HTTP_403_FORBIDDEN,
            )

        member_ids = list(
            ConversationMember.objects.filter(conversation=conv).values_list(
                "user_id", flat=True
            )
        )
        # Clean up uploaded media files on disk
        for m in conv.messages.exclude(media=""):
            if m.media:
                m.media.delete(save=False)
        if conv.group_image:
            conv.group_image.delete(save=False)

        deleted_id = conv.id
        conv.delete()

        for uid in member_ids:
            _broadcast(
                f"user_{uid}",
                {
                    "type": "conversation_deleted_event",
                    "conversation_id": deleted_id,
                },
            )
        return Response({"conversation_id": deleted_id, "deleted": True})


class GroupMembersView(APIView):
    def post(self, request, conv_id):
        conv = get_object_or_404(Conversation, id=conv_id, is_group=True)
        me_member = ConversationMember.objects.filter(
            conversation=conv, user=request.user
        ).first()
        if not me_member or me_member.role != "admin":
            return Response(
                {"detail": "Only group admins can add members."},
                status=status.HTTP_403_FORBIDDEN,
            )
        raw_ids = request.data.get("user_ids") or []
        if request.data.get("user_id"):
            raw_ids = [request.data.get("user_id")]
        users = User.objects.filter(id__in=raw_ids, is_active=True)
        for u in users:
            ConversationMember.objects.get_or_create(
                conversation=conv, user=u, defaults={"role": "member"}
            )
        _broadcast_to_conv_members(
            conv.id,
            {"type": "conversation_updated_event", "conversation_id": conv.id},
        )
        return Response(ConversationSerializer(conv, context={"request": request}).data)

    def delete(self, request, conv_id, user_id):
        conv = get_object_or_404(Conversation, id=conv_id, is_group=True)
        me_member = ConversationMember.objects.filter(
            conversation=conv, user=request.user
        ).first()
        if not me_member:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        target_id = int(user_id)
        if target_id != request.user.id and me_member.role != "admin":
            return Response(
                {"detail": "Only admins can remove other members."},
                status=status.HTTP_403_FORBIDDEN,
            )

        existing_member_ids = list(
            ConversationMember.objects.filter(conversation=conv).values_list(
                "user_id", flat=True
            )
        )
        ConversationMember.objects.filter(conversation=conv, user_id=target_id).delete()

        # Promote next member to admin if no admin remains
        if not ConversationMember.objects.filter(conversation=conv, role="admin").exists():
            next_member = ConversationMember.objects.filter(conversation=conv).first()
            if next_member:
                next_member.role = "admin"
                next_member.save(update_fields=["role"])

        for uid in existing_member_ids:
            _broadcast(
                f"user_{uid}",
                {"type": "conversation_updated_event", "conversation_id": conv.id},
            )
        return Response({"removed": True, "user_id": target_id})


class ConversationMessagesView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _check_membership(self, conv_id, user):
        conv = get_object_or_404(Conversation, id=conv_id)
        if not ConversationMember.objects.filter(conversation=conv, user=user).exists():
            return None
        return conv

    def get(self, request, conv_id):
        conv = self._check_membership(conv_id, request.user)
        if not conv:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        search = (request.query_params.get("q") or "").strip()
        hidden_ids = HiddenMessage.objects.filter(user=request.user).values_list(
            "message_id", flat=True
        )
        qs = (
            conv.messages.exclude(id__in=hidden_ids)
            .select_related(
                "sender", "reply_to__sender", "call__caller", "call__receiver"
            )
            .prefetch_related("reactions__user")
            .order_by("created_at")
        )
        if search:
            qs = qs.filter(is_deleted=False).filter(
                Q(content__icontains=search) | Q(media_name__icontains=search)
            )

        unread_qs = conv.messages.exclude(id__in=hidden_ids).filter(is_read=False).exclude(sender=request.user)
        read_ids = list(unread_qs.values_list("id", flat=True))
        if read_ids and not search:
            unread_qs.update(is_read=True)
            other_ids = list(
                conv.memberships.exclude(user=request.user).values_list("user_id", flat=True)
            )
            for oid in other_ids:
                _broadcast(
                    f"user_{oid}",
                    {
                        "type": "read_event",
                        "conversation_id": conv.id,
                        "reader_id": request.user.id,
                        "message_ids": read_ids,
                    },
                )

        starred_ids = set(
            StarredMessage.objects.filter(
                user=request.user, message__conversation=conv
            ).values_list("message_id", flat=True)
        )
        serializer = MessageSerializer(
            qs, many=True, context={"request": request, "starred_ids": starred_ids}
        )
        return Response(serializer.data)

    def post(self, request, conv_id):
        conv = self._check_membership(conv_id, request.user)
        if not conv:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)

        if not conv.is_group:
            other_member = (
                conv.memberships.exclude(user=request.user).select_related("user").first()
            )
            if other_member and is_blocked_either_way(request.user, other_member.user):
                return Response(
                    {"detail": "Messaging is disabled because one of you has blocked the other."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        content = (request.data.get("content") or "").strip()
        uploaded = request.FILES.get("media")
        reply_to_id = request.data.get("reply_to_id")
        try:
            media_duration = max(0, int(float(request.data.get("media_duration") or 0)))
        except (TypeError, ValueError):
            media_duration = 0

        if not content and not uploaded:
            return Response(
                {"detail": "Provide a message or attach a file."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reply_obj = None
        if reply_to_id:
            reply_obj = Message.objects.filter(
                id=reply_to_id, conversation=conv
            ).first()

        media_type = "text"
        media_name = ""
        media_size = 0
        if uploaded:
            content_type = (uploaded.content_type or "").lower()
            media_name = uploaded.name
            media_size = uploaded.size or 0
            if content_type.startswith("image/"):
                media_type = "image"
            elif content_type.startswith("audio/") or media_name.endswith((".webm", ".ogg", ".m4a", ".mp3", ".wav")):
                media_type = "audio" if content_type.startswith("audio/") else "file"
            elif content_type.startswith("video/"):
                media_type = "video"
            else:
                media_type = "file"

        msg = Message.objects.create(
            conversation=conv,
            sender=request.user,
            content=content,
            media=uploaded,
            media_type=media_type,
            media_name=media_name,
            media_size=media_size,
            media_duration=media_duration,
            reply_to=reply_obj,
        )
        conv.updated_at = timezone.now()
        conv.save(update_fields=["updated_at"])

        serialized = _serialize_message_full(msg.id, request=request)
        _broadcast_to_conv_members(conv.id, {"type": "message_event", "message": serialized})
        return Response(serialized, status=status.HTTP_201_CREATED)


class ConversationClearView(APIView):
    """Delete all messages in a conversation (any member for 1:1, admin for groups)."""

    def delete(self, request, conv_id):
        conv = get_object_or_404(Conversation, id=conv_id)
        membership = ConversationMember.objects.filter(
            conversation=conv, user=request.user
        ).first()
        if not membership:
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if conv.is_group and membership.role != "admin":
            return Response(
                {"detail": "Only group admins can clear group chat history."},
                status=status.HTTP_403_FORBIDDEN,
            )

        msgs = conv.messages.exclude(media="")
        for m in msgs:
            if m.media:
                m.media.delete(save=False)

        deleted_count, _ = conv.messages.all().delete()
        conv.updated_at = timezone.now()
        conv.save(update_fields=["updated_at"])

        _broadcast_to_conv_members(
            conv.id,
            {
                "type": "conversation_cleared_event",
                "conversation_id": conv.id,
            },
        )
        return Response({"conversation_id": conv.id, "cleared": True, "deleted_count": deleted_count})


class MessageDetailView(APIView):
    def patch(self, request, message_id):
        msg = get_object_or_404(Message.objects.select_related("conversation"), id=message_id)
        if msg.sender_id != request.user.id:
            return Response(
                {"detail": "You can only edit messages you sent."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if msg.is_deleted or msg.media_type == "call":
            return Response(
                {"detail": "This message cannot be edited."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        new_content = (request.data.get("content") or "").strip()
        if not new_content:
            return Response(
                {"detail": "Message content cannot be empty."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        msg.content = new_content
        msg.is_edited = True
        msg.edited_at = timezone.now()
        msg.save(update_fields=["content", "is_edited", "edited_at"])

        serialized = _serialize_message_full(msg.id, request=request)
        _broadcast_to_conv_members(
            msg.conversation_id,
            {"type": "message_updated_event", "message": serialized},
        )
        return Response(serialized)

    def delete(self, request, message_id):
        msg = get_object_or_404(Message.objects.select_related("conversation"), id=message_id)
        if msg.sender_id != request.user.id:
            return Response(
                {"detail": "You can only delete messages you sent."},
                status=status.HTTP_403_FORBIDDEN,
            )
        msg.is_deleted = True
        msg.content = ""
        msg.save(update_fields=["is_deleted", "content"])
        MessageReaction.objects.filter(message=msg).delete()

        _broadcast_to_conv_members(
            msg.conversation_id,
            {
                "type": "message_deleted_event",
                "conversation_id": msg.conversation_id,
                "message_id": msg.id,
            },
        )
        return Response({"id": msg.id, "is_deleted": True})


class MessageReactView(APIView):
    def post(self, request, message_id):
        msg = get_object_or_404(Message, id=message_id)
        if not ConversationMember.objects.filter(
            conversation_id=msg.conversation_id, user=request.user
        ).exists():
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if msg.is_deleted or msg.media_type == "call":
            return Response(
                {"detail": "Cannot react to this message."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        emoji = (request.data.get("emoji") or "").strip()[:16]
        if not emoji:
            return Response({"detail": "Emoji is required."}, status=status.HTTP_400_BAD_REQUEST)

        existing = MessageReaction.objects.filter(message=msg, user=request.user).first()
        if existing and existing.emoji == emoji:
            existing.delete()
        elif existing:
            existing.emoji = emoji
            existing.save(update_fields=["emoji"])
        else:
            MessageReaction.objects.create(message=msg, user=request.user, emoji=emoji)

        reactions = MessageReactionSerializer(
            msg.reactions.select_related("user").all(), many=True
        ).data
        _broadcast_to_conv_members(
            msg.conversation_id,
            {
                "type": "reaction_event",
                "conversation_id": msg.conversation_id,
                "message_id": msg.id,
                "reactions": reactions,
            },
        )
        return Response({"message_id": msg.id, "reactions": reactions})


class MessageDeleteForMeView(APIView):
    """WhatsApp-style 'Delete for me': hides any message only for the current user."""

    def post(self, request, message_id):
        msg = get_object_or_404(Message, id=message_id)
        if not ConversationMember.objects.filter(
            conversation_id=msg.conversation_id, user=request.user
        ).exists():
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        HiddenMessage.objects.get_or_create(user=request.user, message=msg)
        StarredMessage.objects.filter(user=request.user, message=msg).delete()
        return Response({"message_id": msg.id, "hidden_for_me": True})


class MessageStarView(APIView):
    """Toggle Star / Unstar on a message for the current user."""

    def post(self, request, message_id):
        msg = get_object_or_404(Message, id=message_id)
        if not ConversationMember.objects.filter(
            conversation_id=msg.conversation_id, user=request.user
        ).exists():
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if msg.is_deleted:
            return Response(
                {"detail": "Cannot star a deleted message."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing = StarredMessage.objects.filter(user=request.user, message=msg).first()
        if existing:
            existing.delete()
            is_starred = False
        else:
            StarredMessage.objects.create(user=request.user, message=msg)
            is_starred = True
        return Response({"message_id": msg.id, "is_starred": is_starred})


class MessagePinView(APIView):
    """Pin or unpin a message in a conversation (real-time for all members)."""

    def post(self, request, message_id):
        msg = get_object_or_404(Message, id=message_id)
        if not ConversationMember.objects.filter(
            conversation_id=msg.conversation_id, user=request.user
        ).exists():
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if msg.is_deleted:
            return Response(
                {"detail": "Cannot pin a deleted message."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if msg.is_pinned:
            msg.is_pinned = False
            msg.pinned_at = None
            msg.pinned_by = None
        else:
            msg.is_pinned = True
            msg.pinned_at = timezone.now()
            msg.pinned_by = request.user
        msg.save(update_fields=["is_pinned", "pinned_at", "pinned_by"])

        serialized = _serialize_message_full(msg.id, request=request)
        _broadcast_to_conv_members(
            msg.conversation_id,
            {"type": "message_updated_event", "message": serialized},
        )
        return Response(serialized)


class MessageForwardView(APIView):
    """Forward a message to one or more conversations."""

    def post(self, request, message_id):
        original = get_object_or_404(Message, id=message_id)
        if not ConversationMember.objects.filter(
            conversation_id=original.conversation_id, user=request.user
        ).exists():
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if original.is_deleted or original.media_type == "call":
            return Response(
                {"detail": "Cannot forward this message."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_ids = request.data.get("conversation_ids") or []
        if not target_ids:
            return Response(
                {"detail": "Select at least one chat to forward to."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        forwarded = []
        for cid in target_ids[:10]:
            try:
                cid = int(cid)
            except (TypeError, ValueError):
                continue
            conv = Conversation.objects.filter(id=cid).first()
            if not conv or not ConversationMember.objects.filter(
                conversation=conv, user=request.user
            ).exists():
                continue
            if not conv.is_group:
                other = conv.memberships.exclude(user=request.user).select_related("user").first()
                if other and is_blocked_either_way(request.user, other.user):
                    continue

            new_msg = Message.objects.create(
                conversation=conv,
                sender=request.user,
                content=original.content,
                media=original.media,
                media_type=original.media_type,
                media_name=original.media_name,
                media_size=original.media_size,
                media_duration=original.media_duration,
                is_forwarded=True,
            )
            conv.updated_at = timezone.now()
            conv.save(update_fields=["updated_at"])
            serialized = _serialize_message_full(new_msg.id, request=request)
            _broadcast_to_conv_members(
                conv.id, {"type": "message_event", "message": serialized}
            )
            forwarded.append(serialized)

        return Response({"forwarded_count": len(forwarded), "messages": forwarded}, status=status.HTTP_201_CREATED)


class MessageTranslateView(APIView):
    """Translate a message server-side via free Google Translate endpoint (no API key needed)."""

    def post(self, request, message_id):
        msg = get_object_or_404(Message, id=message_id)
        if not ConversationMember.objects.filter(
            conversation_id=msg.conversation_id, user=request.user
        ).exists():
            return Response({"detail": "Forbidden."}, status=status.HTTP_403_FORBIDDEN)
        if msg.is_deleted or not (msg.content or "").strip():
            return Response(
                {"detail": "No text to translate."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_lang = (request.data.get("target_lang") or "en").strip()[:10]
        encoded = urllib.parse.quote(msg.content)
        url = (
            "https://translate.googleapis.com/translate_a/single"
            f"?client=gtx&sl=auto&tl={urllib.parse.quote(target_lang)}&dt=t&q={encoded}"
        )
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            translated = "".join(part[0] for part in data[0] if part and part[0])
            source_lang = data[2] if len(data) > 2 else "auto"
            return Response(
                {
                    "message_id": msg.id,
                    "translated_text": translated,
                    "source_lang": source_lang,
                    "target_lang": target_lang,
                }
            )
        except Exception:
            return Response(
                {"detail": "Translation service is temporarily unavailable."},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class StarredMessagesView(APIView):
    def get(self, request):
        starred = (
            StarredMessage.objects.filter(user=request.user, message__is_deleted=False)
            .select_related("message__sender", "message__reply_to__sender")
            .prefetch_related("message__reactions__user")
            .order_by("-created_at")[:100]
        )
        msgs = [s.message for s in starred]
        starred_ids = {m.id for m in msgs}
        return Response(
            MessageSerializer(
                msgs, many=True, context={"request": request, "starred_ids": starred_ids}
            ).data
        )


class StatusListCreateView(APIView):
    """24-hour WhatsApp-style Status updates visible only to self + Saved Contacts."""

    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        now = timezone.now()
        # Clean up expired media rows lazily
        expired = StatusUpdate.objects.filter(expires_at__lte=now)
        for st in expired.exclude(media=""):
            if st.media:
                st.media.delete(save=False)
        expired.delete()

        my_qs = StatusUpdate.objects.filter(user=request.user, expires_at__gt=now).order_by("created_at")
        my_statuses = StatusUpdateSerializer(my_qs, many=True, context={"request": request}).data

        saved_entries = (
            SavedContact.objects.filter(owner=request.user, contact_user__is_active=True)
            .select_related("contact_user")
        )
        saved_map = {
            e.contact_user_id: (e.nickname.strip() if e.nickname and e.nickname.strip() else e.contact_user.name)
            for e in saved_entries
        }

        contact_qs = (
            StatusUpdate.objects.filter(
                user_id__in=list(saved_map.keys()),
                expires_at__gt=now,
            )
            .select_related("user")
            .order_by("created_at")
        )
        viewed_ids = set(
            StatusView.objects.filter(viewer=request.user, status__expires_at__gt=now).values_list(
                "status_id", flat=True
            )
        )

        grouped = {}
        for st in contact_qs:
            uid = st.user_id
            if uid not in grouped:
                grouped[uid] = {
                    "user": UserPublicSerializer(st.user, context={"request": request}).data,
                    "display_name": saved_map.get(uid, st.user.name),
                    "statuses": [],
                    "has_unseen": False,
                    "latest_at": st.created_at.isoformat(),
                }
            data = StatusUpdateSerializer(
                st, context={"request": request, "viewed_ids": viewed_ids}
            ).data
            grouped[uid]["statuses"].append(data)
            if not data["is_viewed"]:
                grouped[uid]["has_unseen"] = True
            grouped[uid]["latest_at"] = st.created_at.isoformat()

        contact_groups = sorted(
            grouped.values(),
            key=lambda g: (not g["has_unseen"], g["latest_at"]),
            reverse=False,
        )
        # Put unseen first, then most recent first within each bucket
        unseen = sorted([g for g in contact_groups if g["has_unseen"]], key=lambda g: g["latest_at"], reverse=True)
        seen = sorted([g for g in contact_groups if not g["has_unseen"]], key=lambda g: g["latest_at"], reverse=True)

        return Response(
            {
                "my_statuses": my_statuses,
                "contact_statuses": unseen + seen,
            }
        )

    def post(self, request):
        text = (request.data.get("text") or "").strip()
        bg_color = (request.data.get("bg_color") or "emerald").strip()[:60]
        uploaded = request.FILES.get("media")

        if not text and not uploaded:
            return Response(
                {"detail": "Write a status text or upload a photo/video."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        status_type = "text"
        if uploaded:
            ctype = (uploaded.content_type or "").lower()
            status_type = "video" if ctype.startswith("video/") else "image"

        st = StatusUpdate.objects.create(
            user=request.user,
            status_type=status_type,
            text=text[:500],
            bg_color=bg_color,
            media=uploaded,
        )
        return Response(
            StatusUpdateSerializer(st, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class StatusDetailView(APIView):
    def delete(self, request, status_id):
        st = get_object_or_404(StatusUpdate, id=status_id)
        if st.user_id != request.user.id:
            return Response(
                {"detail": "You can only delete your own status."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if st.media:
            st.media.delete(save=False)
        st.delete()
        return Response({"deleted": True, "status_id": int(status_id)})


class StatusMarkView(APIView):
    def post(self, request, status_id):
        st = get_object_or_404(StatusUpdate, id=status_id)
        if st.user_id != request.user.id:
            StatusView.objects.get_or_create(status=st, viewer=request.user)
        return Response({"viewed": True, "status_id": int(status_id)})


class CallHistoryView(APIView):
    def get(self, request):
        calls = (
            Call.objects.filter(Q(caller=request.user) | Q(receiver=request.user))
            .select_related("caller", "receiver")
            .order_by("-started_at")[:60]
        )
        return Response(CallSerializer(calls, many=True, context={"request": request}).data)

    def delete(self, request, call_id=None):
        """Delete a single call log or clear all call logs for the current user."""
        user_calls = Call.objects.filter(Q(caller=request.user) | Q(receiver=request.user))
        if call_id is not None:
            call = get_object_or_404(user_calls, id=call_id)
            Message.objects.filter(call_id=call.id).delete()
            call.delete()
            return Response({"deleted": True, "call_id": int(call_id)})

        call_ids = list(user_calls.values_list("id", flat=True))
        if call_ids:
            Message.objects.filter(call_id__in=call_ids).delete()
        deleted_count, _ = user_calls.delete()
        return Response({"cleared": True, "deleted_count": deleted_count})


class BlockedUsersView(APIView):
    def get(self, request):
        entries = BlockedUser.objects.filter(blocker=request.user).select_related("blocked")
        return Response(BlockedUserSerializer(entries, many=True, context={"request": request}).data)

    def post(self, request):
        user_id = request.data.get("user_id")
        target = get_object_or_404(User, id=user_id)
        if target.id == request.user.id:
            return Response({"detail": "You cannot block yourself."}, status=status.HTTP_400_BAD_REQUEST)
        entry, _ = BlockedUser.objects.get_or_create(blocker=request.user, blocked=target)
        for uid in (request.user.id, target.id):
            _broadcast(
                f"user_{uid}",
                {
                    "type": "block_event",
                    "blocker_id": request.user.id,
                    "blocked_id": target.id,
                    "is_blocked": True,
                },
            )
        return Response(BlockedUserSerializer(entry, context={"request": request}).data, status=status.HTTP_201_CREATED)

    def delete(self, request, user_id):
        BlockedUser.objects.filter(blocker=request.user, blocked_id=user_id).delete()
        for uid in (request.user.id, user_id):
            _broadcast(
                f"user_{uid}",
                {
                    "type": "block_event",
                    "blocker_id": request.user.id,
                    "blocked_id": int(user_id),
                    "is_blocked": False,
                },
            )
        return Response({"unblocked": True, "user_id": int(user_id)})
