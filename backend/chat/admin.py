from django.contrib import admin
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
)


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("id", "phone", "name", "is_online", "last_seen", "created_at")
    search_fields = ("phone", "name")


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ("id", "is_group", "name", "created_by", "created_at", "updated_at")
    list_filter = ("is_group",)


@admin.register(ConversationMember)
class ConversationMemberAdmin(admin.ModelAdmin):
    list_display = ("id", "conversation", "user", "role", "joined_at")


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "conversation",
        "sender",
        "media_type",
        "is_read",
        "is_edited",
        "is_deleted",
        "created_at",
    )
    list_filter = ("media_type", "is_read", "is_edited", "is_deleted")


@admin.register(MessageReaction)
class MessageReactionAdmin(admin.ModelAdmin):
    list_display = ("id", "message", "user", "emoji", "created_at")


@admin.register(Call)
class CallAdmin(admin.ModelAdmin):
    list_display = ("id", "caller", "receiver", "call_type", "status", "started_at", "ended_at")
    list_filter = ("call_type", "status")


@admin.register(BlockedUser)
class BlockedUserAdmin(admin.ModelAdmin):
    list_display = ("id", "blocker", "blocked", "created_at")


@admin.register(SavedContact)
class SavedContactAdmin(admin.ModelAdmin):
    list_display = ("id", "owner", "contact_user", "nickname", "created_at")
    search_fields = ("owner__phone", "contact_user__phone", "nickname")


@admin.register(StarredMessage)
class StarredMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "message", "created_at")


@admin.register(HiddenMessage)
class HiddenMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "message", "created_at")


@admin.register(StatusUpdate)
class StatusUpdateAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "status_type", "created_at", "expires_at")
    list_filter = ("status_type",)


@admin.register(StatusView)
class StatusViewAdmin(admin.ModelAdmin):
    list_display = ("id", "status", "viewer", "viewed_at")


@admin.register(PhoneOTP)
class PhoneOTPAdmin(admin.ModelAdmin):
    list_display = ("id", "phone", "attempts", "is_used", "created_at", "expires_at")
    search_fields = ("phone",)
