from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from chat.models import Call, Conversation, ConversationMember, Message, User


class Command(BaseCommand):
    help = "Seed demo users, conversations, messages, and call logs for ConnectX."

    def handle(self, *args, **options):
        demo_users = [
            {
                "phone": "+919876543210",
                "name": "Aksh Patel",
                "about": "Building ConnectX — real-time chat & voice calls.",
                "password": "password123",
            },
            {
                "phone": "+919123456789",
                "name": "Krish Sharma",
                "about": "Available for ConnectX voice calls!",
                "password": "password123",
            },
            {
                "phone": "+919988776655",
                "name": "Priya Nair",
                "about": "UI/UX designer • Coffee & playlists",
                "password": "password123",
            },
            {
                "phone": "+919000111222",
                "name": "Rohan Verma",
                "about": "At work — message me on ConnectX",
                "password": "password123",
            },
        ]

        created_users = {}
        for item in demo_users:
            user, created = User.objects.get_or_create(
                phone=item["phone"],
                defaults={"name": item["name"], "about": item["about"]},
            )
            if created or not user.has_usable_password():
                user.set_password(item["password"])
                user.save()
                self.stdout.write(self.style.SUCCESS(f"Ready user: {user.name} ({user.phone})"))
            created_users[item["phone"]] = user

        aksh = created_users["+919876543210"]
        krish = created_users["+919123456789"]
        priya = created_users["+919988776655"]
        rohan = created_users["+919000111222"]

        def ensure_chat(u1, u2, messages):
            existing = (
                Conversation.objects.filter(memberships__user=u1)
                .filter(memberships__user=u2)
                .first()
            )
            if existing and existing.messages.exists():
                return existing
            conv = existing or Conversation.objects.create()
            ConversationMember.objects.get_or_create(conversation=conv, user=u1)
            ConversationMember.objects.get_or_create(conversation=conv, user=u2)
            now = timezone.now()
            for idx, (sender, text, minutes_ago, is_read) in enumerate(messages):
                msg = Message.objects.create(
                    conversation=conv,
                    sender=sender,
                    content=text,
                    is_read=is_read,
                )
                Message.objects.filter(id=msg.id).update(
                    created_at=now - timedelta(minutes=minutes_ago)
                )
            conv.updated_at = now - timedelta(minutes=messages[-1][2])
            conv.save(update_fields=["updated_at"])
            return conv

        ensure_chat(
            aksh,
            krish,
            [
                (aksh, "Hey Krish! Welcome to ConnectX 🚀", 42, True),
                (krish, "Yo Aksh! This UI looks insanely clean and fast.", 40, True),
                (aksh, "Try hitting the phone button above whenever you want to test WebRTC voice calling.", 38, True),
                (krish, "On it! I'm free in 2 mins for a quick test call.", 12, False),
            ],
        )

        ensure_chat(
            aksh,
            priya,
            [
                (priya, "Hey Aksh, I reviewed the dark & light theme contrast tokens.", 180, True),
                (aksh, "Awesome! Did the emerald outgoing bubbles feel balanced?", 175, True),
                (priya, "Spot on. Typography and spacing look super crisp.", 165, True),
            ],
        )

        ensure_chat(
            aksh,
            rohan,
            [
                (rohan, "Can you send over the ConnectX architecture diagram?", 1440, True),
                (aksh, "Sure, sharing it here right after our standup.", 1420, True),
            ],
        )

        if not Call.objects.exists():
            now = timezone.now()
            c1 = Call.objects.create(caller=krish, receiver=aksh, status="ended")
            Call.objects.filter(id=c1.id).update(
                started_at=now - timedelta(hours=3),
                answered_at=now - timedelta(hours=3) + timedelta(seconds=6),
                ended_at=now - timedelta(hours=3) + timedelta(minutes=4, seconds=28),
            )
            c2 = Call.objects.create(caller=aksh, receiver=priya, status="missed")
            Call.objects.filter(id=c2.id).update(
                started_at=now - timedelta(hours=6),
                ended_at=now - timedelta(hours=6) + timedelta(seconds=24),
            )
            c3 = Call.objects.create(caller=rohan, receiver=aksh, status="rejected")
            Call.objects.filter(id=c3.id).update(
                started_at=now - timedelta(days=1),
                ended_at=now - timedelta(days=1) + timedelta(seconds=8),
            )

        self.stdout.write(self.style.SUCCESS("ConnectX demo data ready! Password for demo accounts: password123"))
