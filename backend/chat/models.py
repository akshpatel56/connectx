import re
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


def normalize_phone(raw_phone: str) -> str:
    """Normalize mobile numbers to digits with optional leading '+'."""
    if not raw_phone:
        return ""
    cleaned = re.sub(r"[^\d+]", "", raw_phone.strip())
    if cleaned.startswith("00"):
        cleaned = "+" + cleaned[2:]
    if not cleaned.startswith("+") and len(cleaned) == 10:
        cleaned = "+91" + cleaned
    return cleaned


class UserManager(BaseUserManager):
    def create_user(self, phone, name, password=None, **extra_fields):
        if not phone:
            raise ValueError("A mobile number is required.")
        phone = normalize_phone(phone)
        user = self.model(phone=phone, name=name.strip(), **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, phone, name="Admin", password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        return self.create_user(phone, name, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    phone = models.CharField(max_length=20, unique=True, db_index=True)
    name = models.CharField(max_length=120)
    profile_image = models.ImageField(upload_to="avatars/", blank=True, null=True)
    about = models.CharField(
        max_length=220,
        default="Hey there! I am using ConnectX.",
        blank=True,
    )
    is_online = models.BooleanField(default=False)
    last_seen = models.DateTimeField(default=timezone.now)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = ["name"]

    objects = UserManager()

    class Meta:
        db_table = "connectx_user"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.phone})"


class Conversation(models.Model):
    is_group = models.BooleanField(default=False)
    name = models.CharField(max_length=120, blank=True, default="")
    description = models.CharField(max_length=280, blank=True, default="")
    group_image = models.ImageField(upload_to="groups/", blank=True, null=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_groups",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "connectx_conversation"
        ordering = ["-updated_at"]

    def __str__(self):
        if self.is_group and self.name:
            return f"Group: {self.name} (#{self.id})"
        return f"Conversation #{self.id}"


class ConversationMember(models.Model):
    ROLE_CHOICES = [
        ("admin", "Admin"),
        ("member", "Member"),
    ]

    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="memberships"
    )
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="conversation_memberships"
    )
    role = models.CharField(max_length=12, choices=ROLE_CHOICES, default="member")
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "connectx_conversation_member"
        unique_together = ("conversation", "user")

    def __str__(self):
        return f"{self.user.phone} ({self.role}) in Conversation #{self.conversation_id}"


class Call(models.Model):
    STATUS_CHOICES = [
        ("ringing", "Ringing"),
        ("accepted", "Accepted"),
        ("rejected", "Rejected"),
        ("missed", "Missed"),
        ("ended", "Ended"),
        ("busy", "Busy"),
    ]
    TYPE_CHOICES = [
        ("audio", "Audio"),
        ("video", "Video"),
    ]

    caller = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="outgoing_calls"
    )
    receiver = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="incoming_calls"
    )
    call_type = models.CharField(max_length=10, choices=TYPE_CHOICES, default="audio")
    status = models.CharField(
        max_length=16, choices=STATUS_CHOICES, default="ringing"
    )
    started_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "connectx_call"
        ordering = ["-started_at"]

    @property
    def duration_seconds(self) -> int:
        if self.answered_at and self.ended_at:
            delta = (self.ended_at - self.answered_at).total_seconds()
            return max(0, int(delta))
        return 0

    def __str__(self):
        return f"{self.call_type.title()} Call #{self.id}: {self.caller.phone} -> {self.receiver.phone} ({self.status})"


class Message(models.Model):
    MEDIA_TYPE_CHOICES = [
        ("text", "Text"),
        ("image", "Image"),
        ("video", "Video"),
        ("audio", "Audio"),
        ("file", "File"),
        ("call", "Call"),
    ]

    sender = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="sent_messages"
    )
    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages"
    )
    content = models.TextField(blank=True, default="")
    media = models.FileField(upload_to="chat_media/", blank=True, null=True)
    media_type = models.CharField(
        max_length=12, choices=MEDIA_TYPE_CHOICES, default="text"
    )
    media_name = models.CharField(max_length=255, blank=True, default="")
    media_size = models.BigIntegerField(default=0)
    media_duration = models.IntegerField(default=0)
    reply_to = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="replies",
    )
    call = models.ForeignKey(
        Call,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="messages",
    )
    is_read = models.BooleanField(default=False)
    is_edited = models.BooleanField(default=False)
    edited_at = models.DateTimeField(null=True, blank=True)
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "connectx_message"
        ordering = ["created_at"]

    def __str__(self):
        return f"Msg #{self.id} from {self.sender.phone}"


class MessageReaction(models.Model):
    message = models.ForeignKey(
        Message, on_delete=models.CASCADE, related_name="reactions"
    )
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="message_reactions"
    )
    emoji = models.CharField(max_length=16)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "connectx_message_reaction"
        unique_together = ("message", "user")

    def __str__(self):
        return f"{self.user.phone} reacted {self.emoji} on Msg #{self.message_id}"


class BlockedUser(models.Model):
    blocker = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="blocked_entries"
    )
    blocked = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="blocked_by_entries"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "connectx_blocked_user"
        unique_together = ("blocker", "blocked")

    def __str__(self):
        return f"{self.blocker.phone} blocked {self.blocked.phone}"
