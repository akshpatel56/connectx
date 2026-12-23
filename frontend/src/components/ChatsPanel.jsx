import React, { useMemo, useState } from "react";
import {
  Ban,
  Check,
  CheckCheck,
  FileText,
  Film,
  Image as ImageIcon,
  MessageSquarePlus,
  Mic,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import { formatDuration, formatListTime } from "../lib/format";

export default function ChatsPanel({
  conversations,
  activeConvId,
  onSelectConversation,
  currentUserId,
  typingMap,
  onOpenContacts,
  onOpenCreateGroup,
  onRequestDeleteChat,
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all"); // all | unread | groups

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filter === "unread" && (!conv.unread_count || conv.unread_count === 0)) {
        return false;
      }
      if (filter === "groups" && !conv.is_group) {
        return false;
      }
      if (!q) return true;
      const title = conv.is_group ? conv.name : conv.other_user?.name;
      const phone = conv.is_group ? "" : conv.other_user?.phone;
      const titleMatch = title?.toLowerCase().includes(q);
      const phoneMatch = phone?.toLowerCase().includes(q);
      const msgMatch = conv.last_message?.content?.toLowerCase().includes(q);
      return titleMatch || phoneMatch || msgMatch;
    });
  }, [conversations, query, filter]);

  const unreadCount = conversations.filter((c) => c.unread_count > 0).length;
  const groupsCount = conversations.filter((c) => c.is_group).length;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Chats</h2>
          <p className="text-[11px] text-cx-muted">Real-time conversations &amp; groups</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenCreateGroup}
            title="Create Group Chat"
            className="w-9 h-9 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-ink flex items-center justify-center transition"
          >
            <Users className="w-[17px] h-[17px]" />
          </button>
          <button
            type="button"
            onClick={onOpenContacts}
            title="Start new chat by phone number"
            className="w-9 h-9 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-ink flex items-center justify-center transition"
          >
            <MessageSquarePlus className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-4 pb-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chat, group or phone..."
            className="w-full rounded-xl bg-cx-elevated pl-9 pr-8 py-2 text-sm outline-none border border-transparent focus:border-cx-emerald/50 transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-cx-subtle hover:text-cx-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-2 mt-2.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
              filter === "all"
                ? "bg-cx-emerald/15 text-cx-emerald"
                : "bg-cx-elevated text-cx-muted hover:text-cx-ink"
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
              filter === "unread"
                ? "bg-cx-emerald/15 text-cx-emerald"
                : "bg-cx-elevated text-cx-muted hover:text-cx-ink"
            }`}
          >
            Unread {unreadCount > 0 ? `(${unreadCount})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setFilter("groups")}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
              filter === "groups"
                ? "bg-cx-emerald/15 text-cx-emerald"
                : "bg-cx-elevated text-cx-muted hover:text-cx-ink"
            }`}
          >
            Groups {groupsCount > 0 ? `(${groupsCount})` : ""}
          </button>
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto cx-scroll px-2 pb-4">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-cx-elevated flex items-center justify-center text-cx-muted mb-3">
              <UserPlus className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold">
              {filter === "groups" ? "No groups yet" : "No conversations found"}
            </p>
            <p className="text-xs text-cx-muted mt-1">
              {filter === "groups"
                ? "Create a group chat with multiple registered users."
                : "Search a registered mobile number in Contacts to start chatting."}
            </p>
            <button
              type="button"
              onClick={filter === "groups" ? onOpenCreateGroup : onOpenContacts}
              className="mt-4 px-4 py-2 rounded-xl bg-cx-emerald text-white text-xs font-semibold hover:bg-[#029977] transition"
            >
              {filter === "groups" ? "Create New Group" : "Find Users by Phone"}
            </button>
          </div>
        ) : (
          <div className="space-y-0.5">
            {filtered.map((conv) => {
              const isGroup = Boolean(conv.is_group);
              const other = conv.other_user;
              const title = isGroup ? conv.name : other?.name || "Unknown";
              const isActive = conv.id === activeConvId;
              const last = conv.last_message;
              const isMine = last?.sender?.id === currentUserId;
              const typing = typingMap[conv.id];
              const isTyping = Boolean(typing?.isTyping);
              const time = formatListTime(last?.created_at || conv.updated_at);

              const canDelete = !isGroup || conv.my_role === "admin";

              return (
                <div
                  key={conv.id}
                  className={`relative group w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl transition ${
                    isActive ? "bg-cx-active" : "hover:bg-cx-hover"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left"
                  >
                  <Avatar user={other} conversation={conv} size="md" showStatus={!isGroup} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[14px] truncate flex items-center gap-1.5">
                        {title}
                        {!isGroup && (conv.is_blocked_by_me || conv.has_blocked_me) && (
                          <Ban className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                      </span>
                      <span
                        className={`text-[11px] shrink-0 tabular-nums ${
                          conv.unread_count > 0
                            ? "text-cx-emerald font-semibold"
                            : "text-cx-subtle"
                        }`}
                      >
                        {time}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0 text-[12.5px] text-cx-muted">
                        {isTyping ? (
                          <span className="text-cx-emerald font-medium truncate">
                            {isGroup && typing.userName
                              ? `${typing.userName.split(" ")[0]} is typing...`
                              : "typing..."}
                          </span>
                        ) : last ? (
                          <>
                            {isMine && !last.is_deleted && last.media_type !== "call" && (
                              <span className="shrink-0">
                                {last.is_read ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-cx-tick" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-cx-subtle" />
                                )}
                              </span>
                            )}
                            {isGroup && !isMine && !last.is_deleted && last.sender?.name && (
                              <span className="font-semibold text-cx-ink/80 shrink-0">
                                {last.sender.name.split(" ")[0]}:
                              </span>
                            )}
                            {last.is_deleted ? (
                              <span className="italic text-cx-subtle truncate">
                                Message deleted
                              </span>
                            ) : last.media_type === "image" ? (
                              <span className="flex items-center gap-1 truncate">
                                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                                {last.content || "Photo"}
                              </span>
                            ) : last.media_type === "video" ? (
                              <span className="flex items-center gap-1 truncate">
                                <Film className="w-3.5 h-3.5 shrink-0" />
                                {last.content || "Video"}
                              </span>
                            ) : last.media_type === "audio" ? (
                              <span className="flex items-center gap-1 truncate">
                                <Mic className="w-3.5 h-3.5 shrink-0 text-cx-emerald" />
                                Voice note ({formatDuration(last.media_duration)})
                              </span>
                            ) : last.media_type === "call" ? (
                              <span className="flex items-center gap-1 truncate">
                                {last.call_info?.call_type === "video" ? (
                                  <Video className="w-3.5 h-3.5 shrink-0 text-cx-emerald" />
                                ) : (
                                  <Phone className="w-3.5 h-3.5 shrink-0 text-cx-emerald" />
                                )}
                                {last.call_info?.call_type === "video"
                                  ? "Video call"
                                  : "Voice call"}
                              </span>
                            ) : last.media_type === "file" ? (
                              <span className="flex items-center gap-1 truncate">
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                {last.media_name || last.content || "Document"}
                              </span>
                            ) : (
                              <span className="truncate">{last.content}</span>
                            )}
                          </>
                        ) : (
                          <span className="italic text-cx-subtle truncate">
                            Say hello on ConnectX
                          </span>
                        )}
                      </div>

                      {conv.unread_count > 0 && (
                        <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-cx-emerald text-white text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                  </button>

                  {canDelete && onRequestDeleteChat && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRequestDeleteChat(conv);
                      }}
                      title={isGroup ? "Delete group" : "Delete chat"}
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-cx-subtle hover:text-white hover:bg-rose-500 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
