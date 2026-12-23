from django.db.models import Q
from rest_framework import serializers
from .models import (
    BlockedUser,
    Call,
    Conversation,
    ConversationMember,
    Message,
    MessageReaction,
    SavedContact,
    StarredMessage,
    StatusUpdate,
    StatusView,
    User,
    normalize_phone,
)


def build_media_url(request, file_field):
    if not file_field:
        return None
    url = file_field.url
    if request is not None:
        return request.build_absolute_uri(url)
    return url


class UserPublicSerializer(serializers.ModelSerializer):
    profile_image_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "phone",
            "name",
            "about",
            "profile_image_url",
            "is_online",
            "last_seen",
            "created_at",
        ]

    def get_profile_image_url(self, obj):
        return build_media_url(self.context.get("request"), obj.profile_image)


class RegisterSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(max_length=20)
    password = serializers.CharField(write_only=True, min_length=6)
    profile_image = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = User
        fields = ["id", "phone", "name", "password", "about", "profile_image"]

    def validate_phone(self, value):
        normalized = normalize_phone(value)
        digits = "".join(ch for ch in normalized if ch.isdigit())
        if len(digits) < 7 or len(digits) > 15:
            raise serializers.ValidationError("Enter a valid mobile number (7–15 digits).")
        exists = User.objects.filter(phone=normalized).exists()
        if not exists and len(digits) >= 10:
            exists = User.objects.filter(phone__endswith=digits[-10:]).exists()
        if exists:
            raise serializers.ValidationError(
                "This mobile number is already registered on ConnectX. Please sign in instead."
            )
        return normalized

    def create(self, validated_data):
        password = validated_data.pop("password")
        phone = validated_data.pop("phone")
        name = validated_data.pop("name")
        return User.objects.create_user(phone=phone, name=name, password=password, **validated_data)


class LoginSerializer(serializers.Serializer):
    phone = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        phone = normalize_phone(attrs.get("phone", ""))
        password = attrs.get("password", "")
        digits = "".join(ch for ch in phone if ch.isdigit())

        user = User.objects.filter(phone=phone).first()
        if not user and len(digits) >= 10:
            user = User.objects.filter(phone__endswith=digits[-10:]).first()

        if not user or not user.check_password(password):
            raise serializers.ValidationError("Invalid mobile number or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account has been disabled.")

        attrs["user"] = user
        return attrs


class ProfileUpdateSerializer(serializers.ModelSerializer):
    profile_image = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = User
        fields = ["name", "about", "profile_image"]


class MessageReactionSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    user_name = serializers.CharField(source="user.name", read_only=True)

    class Meta:
        model = MessageReaction
        fields = ["id", "user_id", "user_name", "emoji"]


class ReplyPreviewSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.name", read_only=True)
    sender_id = serializers.IntegerField(source="sender.id", read_only=True)
    content = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = [
            "id",
            "sender_id",
            "sender_name",
            "content",
            "media_type",
            "media_name",
            "is_deleted",
        ]

    def get_content(self, obj):
        if obj.is_deleted:
            return "This message was deleted"
        return obj.content


class CallSummarySerializer(serializers.ModelSerializer):
    duration_seconds = serializers.IntegerField(read_only=True)
    caller_id = serializers.IntegerField(source="caller.id", read_only=True)
    receiver_id = serializers.IntegerField(source="receiver.id", read_only=True)

    class Meta:
        model = Call
        fields = [
            "id",
            "caller_id",
            "receiver_id",
            "call_type",
            "status",
            "duration_seconds",
            "started_at",
            "ended_at",
        ]


class MessageSerializer(serializers.ModelSerializer):
    sender = UserPublicSerializer(read_only=True)
    media_url = serializers.SerializerMethodField()
    content = serializers.SerializerMethodField()
    reply_to = ReplyPreviewSerializer(read_only=True)
    reactions = MessageReactionSerializer(many=True, read_only=True)
    call_info = CallSummarySerializer(source="call", read_only=True)
    is_starred = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = [
            "id",
            "conversation",
            "sender",
            "content",
            "media_url",
            "media_type",
            "media_name",
            "media_size",
            "media_duration",
            "reply_to",
            "reactions",
            "call_info",
            "is_read",
            "is_edited",
            "edited_at",
            "is_deleted",
            "is_pinned",
            "pinned_at",
            "is_forwarded",
            "is_starred",
            "created_at",
        ]

    def get_is_starred(self, obj):
        starred_ids = self.context.get("starred_ids")
        if starred_ids is not None:
            return obj.id in starred_ids
        request = self.context.get("request")
        me = request.user if request and request.user.is_authenticated else self.context.get("user")
        if not me:
            return False
        return StarredMessage.objects.filter(user=me, message_id=obj.id).exists()

    def get_content(self, obj):
        if obj.is_deleted:
            return "This message was deleted"
        return obj.content

    def get_media_url(self, obj):
        if obj.is_deleted:
            return None
        return build_media_url(self.context.get("request"), obj.media)


class ConversationMemberSerializer(serializers.ModelSerializer):
    user = UserPublicSerializer(read_only=True)

    class Meta:
        model = ConversationMember
        fields = ["id", "user", "role", "joined_at"]


class ConversationSerializer(serializers.ModelSerializer):
    other_user = serializers.SerializerMethodField()
    members = serializers.SerializerMethodField()
    group_image_url = serializers.SerializerMethodField()
    my_role = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    is_blocked_by_me = serializers.SerializerMethodField()
    has_blocked_me = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id",
            "is_group",
            "name",
            "description",
            "group_image_url",
            "created_by",
            "my_role",
            "members",
            "other_user",
            "last_message",
            "unread_count",
            "is_blocked_by_me",
            "has_blocked_me",
            "created_at",
            "updated_at",
        ]

    def _me(self):
        request = self.context.get("request")
        return request.user if request else self.context.get("user")

    def _get_other(self, obj):
        if obj.is_group:
            return None
        me = self._me()
        member = obj.memberships.select_related("user").exclude(user=me).first()
        return member.user if member else None

    def get_other_user(self, obj):
        other = self._get_other(obj)
        if not other:
            return None
        return UserPublicSerializer(other, context=self.context).data

    def get_members(self, obj):
        if not obj.is_group:
            return []
        qs = obj.memberships.select_related("user").order_by("role", "user__name")
        return ConversationMemberSerializer(qs, many=True, context=self.context).data

    def get_group_image_url(self, obj):
        return build_media_url(self.context.get("request"), obj.group_image)

    def get_my_role(self, obj):
        me = self._me()
        if not me:
            return "member"
        m = obj.memberships.filter(user=me).first()
        return m.role if m else "member"

    def get_last_message(self, obj):
        msg = (
            obj.messages.select_related("sender", "reply_to__sender", "call__caller", "call__receiver")
            .prefetch_related("reactions__user")
            .order_by("-created_at")
            .first()
        )
        if not msg:
            return None
        return MessageSerializer(msg, context=self.context).data

    def get_unread_count(self, obj):
        me = self._me()
        if not me:
            return 0
        return (
            obj.messages.filter(is_read=False)
            .exclude(sender=me)
            .exclude(media_type="call")
            .count()
        )

    def get_is_blocked_by_me(self, obj):
        if obj.is_group:
            return False
        me = self._me()
        other = self._get_other(obj)
        if not me or not other:
            return False
        return BlockedUser.objects.filter(blocker=me, blocked=other).exists()

    def get_has_blocked_me(self, obj):
        if obj.is_group:
            return False
        me = self._me()
        other = self._get_other(obj)
        if not me or not other:
            return False
        return BlockedUser.objects.filter(blocker=other, blocked=me).exists()


class CallSerializer(serializers.ModelSerializer):
    caller = UserPublicSerializer(read_only=True)
    receiver = UserPublicSerializer(read_only=True)
    duration_seconds = serializers.IntegerField(read_only=True)

    class Meta:
        model = Call
        fields = [
            "id",
            "caller",
            "receiver",
            "call_type",
            "status",
            "started_at",
            "answered_at",
            "ended_at",
            "duration_seconds",
        ]


class BlockedUserSerializer(serializers.ModelSerializer):
    blocked = UserPublicSerializer(read_only=True)

    class Meta:
        model = BlockedUser
        fields = ["id", "blocked", "created_at"]


class SavedContactSerializer(serializers.ModelSerializer):
    user = UserPublicSerializer(source="contact_user", read_only=True)
    display_name = serializers.SerializerMethodField()

    class Meta:
        model = SavedContact
        fields = ["id", "user", "nickname", "display_name", "created_at"]

    def get_display_name(self, obj):
        return obj.nickname.strip() if obj.nickname and obj.nickname.strip() else obj.contact_user.name


class StatusViewerSerializer(serializers.ModelSerializer):
    viewer = UserPublicSerializer(read_only=True)

    class Meta:
        model = StatusView
        fields = ["id", "viewer", "viewed_at"]


class StatusUpdateSerializer(serializers.ModelSerializer):
    user = UserPublicSerializer(read_only=True)
    media_url = serializers.SerializerMethodField()
    is_viewed = serializers.SerializerMethodField()
    views_count = serializers.SerializerMethodField()
    viewers = serializers.SerializerMethodField()

    class Meta:
        model = StatusUpdate
        fields = [
            "id",
            "user",
            "status_type",
            "text",
            "bg_color",
            "media_url",
            "is_viewed",
            "views_count",
            "viewers",
            "created_at",
            "expires_at",
        ]

    def get_media_url(self, obj):
        return build_media_url(self.context.get("request"), obj.media)

    def get_is_viewed(self, obj):
        viewed_ids = self.context.get("viewed_ids")
        if viewed_ids is not None:
            return obj.id in viewed_ids
        return False

    def get_views_count(self, obj):
        request = self.context.get("request")
        if request and obj.user_id == request.user.id:
            return obj.views.count()
        return 0

    def get_viewers(self, obj):
        request = self.context.get("request")
        if request and obj.user_id == request.user.id:
            qs = obj.views.select_related("viewer").order_by("-viewed_at")[:50]
            return StatusViewerSerializer(qs, many=True, context=self.context).data
        return []


def is_blocked_either_way(user_a: User, user_b: User) -> bool:
    return BlockedUser.objects.filter(
        Q(blocker=user_a, blocked=user_b) | Q(blocker=user_b, blocked=user_a)
    ).exists()
