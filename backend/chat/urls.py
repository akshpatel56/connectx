from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    BlockedUsersView,
    CallHistoryView,
    ChangePasswordView,
    ConversationDetailView,
    ConversationClearView,
    ConversationListCreateView,
    ConversationMessagesView,
    GroupCreateView,
    GroupMembersView,
    LoginView,
    MessageDeleteForMeView,
    MessageDetailView,
    MessageForwardView,
    MessagePinView,
    MessageReactView,
    MessageStarView,
    MessageTranslateView,
    MeView,
    RegisterView,
    SavedContactsView,
    SendOTPView,
    StarredMessagesView,
    StatusDetailView,
    StatusListCreateView,
    StatusMarkView,
    UserDirectoryView,
    VerifyOTPView,
)

urlpatterns = [
    # Auth (WhatsApp-style OTP + legacy password endpoints)
    path("auth/otp/send/", SendOTPView.as_view(), name="otp_send"),
    path("auth/otp/verify/", VerifyOTPView.as_view(), name="otp_verify"),
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="change_password"),
    # Private saved contacts & privacy-first lookup
    path("contacts/", SavedContactsView.as_view(), name="saved_contacts"),
    path("contacts/<int:user_id>/", SavedContactsView.as_view(), name="saved_contact_detail"),
    path("users/", UserDirectoryView.as_view(), name="user_directory"),
    # Conversations & groups
    path("conversations/", ConversationListCreateView.as_view(), name="conversations"),
    path("conversations/group/", GroupCreateView.as_view(), name="group_create"),
    path("conversations/<int:conv_id>/", ConversationDetailView.as_view(), name="conversation_detail"),
    path("conversations/<int:conv_id>/members/", GroupMembersView.as_view(), name="group_members_add"),
    path(
        "conversations/<int:conv_id>/members/<int:user_id>/",
        GroupMembersView.as_view(),
        name="group_members_remove",
    ),
    # Messages, edit & reactions
    path(
        "conversations/<int:conv_id>/messages/",
        ConversationMessagesView.as_view(),
        name="conversation_messages",
    ),
    path(
        "conversations/<int:conv_id>/clear/",
        ConversationClearView.as_view(),
        name="conversation_clear",
    ),
    path("messages/starred/", StarredMessagesView.as_view(), name="messages_starred"),
    path("messages/<int:message_id>/", MessageDetailView.as_view(), name="message_detail"),
    path("messages/<int:message_id>/react/", MessageReactView.as_view(), name="message_react"),
    path("messages/<int:message_id>/delete-for-me/", MessageDeleteForMeView.as_view(), name="message_delete_for_me"),
    path("messages/<int:message_id>/star/", MessageStarView.as_view(), name="message_star"),
    path("messages/<int:message_id>/pin/", MessagePinView.as_view(), name="message_pin"),
    path("messages/<int:message_id>/forward/", MessageForwardView.as_view(), name="message_forward"),
    path("messages/<int:message_id>/translate/", MessageTranslateView.as_view(), name="message_translate"),
    # 24-hour Status / Stories
    path("statuses/", StatusListCreateView.as_view(), name="statuses"),
    path("statuses/<int:status_id>/", StatusDetailView.as_view(), name="status_delete"),
    path("statuses/<int:status_id>/view/", StatusMarkView.as_view(), name="status_view"),
    # Calls
    path("calls/", CallHistoryView.as_view(), name="calls"),
    path("calls/clear/", CallHistoryView.as_view(), name="calls_clear"),
    path("calls/<int:call_id>/", CallHistoryView.as_view(), name="call_delete"),
    # Block management
    path("blocked/", BlockedUsersView.as_view(), name="blocked_list"),
    path("blocked/<int:user_id>/", BlockedUsersView.as_view(), name="blocked_delete"),
]
