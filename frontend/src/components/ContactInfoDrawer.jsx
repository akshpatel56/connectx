import React, { useState } from "react";
import {
  Ban,
  Eraser,
  FileText,
  Image as ImageIcon,
  LogOut,
  Phone,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import { api } from "../lib/api";
import { formatLastSeen } from "../lib/format";

export default function ContactInfoDrawer({
  conversation,
  messages,
  currentUserId,
  onClose,
  onStartCall,
  onToggleBlock,
  onClearChat,
  onDeleteChat,
  onPreviewImage,
  onGroupChanged,
  onToast,
}) {
  const [addingMode, setAddingMode] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [query, setQuery] = useState("");

  if (!conversation) return null;

  const isGroup = Boolean(conversation.is_group);
  const user = conversation.other_user;
  const isAdmin = conversation.my_role === "admin";

  const sharedImages = messages.filter(
    (m) => !m.is_deleted && m.media_type === "image" && m.media_url
  );
  const sharedFiles = messages.filter(
    (m) => !m.is_deleted && m.media_type === "file" && m.media_url
  );

  const memberIds = new Set((conversation.members || []).map((m) => m.user?.id));

  const searchAddable = async (q) => {
    setQuery(q);
    try {
      const entries = await api.getContacts(q);
      const users = entries.map((e) => ({
        ...e.user,
        name: e.display_name || e.user?.name,
      }));
      setSearchResults(users.filter((u) => !memberIds.has(u.id)));
    } catch {
      // ignore
    }
  };

  const handleAddMember = async (userId) => {
    try {
      await api.addGroupMembers(conversation.id, [userId]);
      onToast?.("Member added!", "success");
      setAddingMode(false);
      setQuery("");
      onGroupChanged?.();
    } catch (err) {
      onToast?.(err.message, "error");
    }
  };

  const handleRemoveMember = async (userId, isLeave = false) => {
    try {
      await api.removeGroupMember(conversation.id, userId);
      onToast?.(isLeave ? "You left the group" : "Member removed", "info");
      if (isLeave) onClose();
      onGroupChanged?.(isLeave);
    } catch (err) {
      onToast?.(err.message, "error");
    }
  };

  return (
    <aside className="fixed inset-0 z-40 md:static md:w-[320px] shrink-0 h-full bg-cx-panel border-l border-cx-border flex flex-col animate-fade-in">
      <div className="min-h-[60px] md:h-[66px] px-4 border-b border-cx-border flex items-center justify-between cx-safe-top">
        <h3 className="font-bold text-sm">
          {isGroup ? "Group Info" : "Contact Info"}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-muted"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto cx-scroll p-5 space-y-6">
        <div className="flex flex-col items-center text-center">
          <Avatar
            user={user}
            conversation={conversation}
            size="xl"
            showStatus={!isGroup}
          />
          <h4 className="mt-3 text-lg font-bold">
            {isGroup ? conversation.name : user?.name}
          </h4>
          <p className="text-xs text-cx-muted tabular-nums mt-0.5">
            {isGroup
              ? `${conversation.members?.length || 0} members`
              : user?.phone}
          </p>
          {!isGroup && (
            <p className="text-[11px] mt-1 font-medium text-cx-emerald">
              {user?.is_online ? "Online now" : formatLastSeen(user?.last_seen)}
            </p>
          )}

          {!isGroup && user && (
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                disabled={conversation.is_blocked_by_me || conversation.has_blocked_me}
                onClick={() => onStartCall(user, "audio")}
                className="px-4 py-2 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-40"
              >
                <Phone className="w-3.5 h-3.5" />
                Voice
              </button>
              <button
                type="button"
                disabled={conversation.is_blocked_by_me || conversation.has_blocked_me}
                onClick={() => onStartCall(user, "video")}
                className="px-4 py-2 rounded-xl bg-cx-elevated hover:bg-cx-hover border border-cx-border text-cx-ink text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-40"
              >
                <Video className="w-3.5 h-3.5 text-cx-emerald" />
                Video
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-cx-elevated border border-cx-border p-3.5">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-cx-muted">
            {isGroup ? "Description" : "About"}
          </div>
          <p className="text-sm mt-1">
            {isGroup
              ? conversation.description || "ConnectX Group Chat"
              : user?.about || "Hey there! I am using ConnectX."}
          </p>
        </div>

        {/* Group Members Section */}
        {isGroup && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cx-muted">
                Members ({conversation.members?.length || 0})
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !addingMode;
                    setAddingMode(next);
                    if (next) searchAddable("");
                  }}
                  className="text-xs font-semibold text-cx-emerald hover:underline flex items-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add
                </button>
              )}
            </div>

            {addingMode && (
              <div className="rounded-2xl bg-cx-elevated border border-cx-border p-2.5 space-y-2">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => searchAddable(e.target.value)}
                  placeholder="Search user to add..."
                  className="w-full rounded-xl bg-cx-panel border border-cx-border px-3 py-1.5 text-xs outline-none focus:border-cx-emerald"
                />
                <div className="max-h-36 overflow-y-auto cx-scroll space-y-1">
                  {searchResults.length === 0 ? (
                    <p className="text-[11px] text-cx-subtle text-center py-2">
                      No users available to add.
                    </p>
                  ) : (
                    searchResults.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleAddMember(u.id)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-cx-hover text-left"
                      >
                        <Avatar user={u} size="xs" />
                        <span className="text-xs font-medium flex-1 truncate">{u.name}</span>
                        <UserPlus className="w-3.5 h-3.5 text-cx-emerald" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
              {(conversation.members || []).map((m) => (
                <div key={m.id} className="px-3 py-2 flex items-center gap-2.5">
                  <Avatar user={m.user} size="xs" showStatus />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                      {m.user?.id === currentUserId ? "You" : m.user?.name}
                      {m.role === "admin" && (
                        <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-cx-emerald/15 text-cx-emerald">
                          <ShieldCheck className="w-2.5 h-2.5" />
                          Admin
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] text-cx-muted tabular-nums truncate">
                      {m.user?.phone}
                    </div>
                  </div>
                  {isAdmin && m.user?.id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m.user.id, false)}
                      title="Remove member"
                      className="text-rose-400 hover:bg-rose-500/15 p-1.5 rounded-lg transition"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Shared media */}
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-muted mb-2">
            <ImageIcon className="w-3.5 h-3.5 text-cx-emerald" />
            Shared Photos ({sharedImages.length})
          </div>
          {sharedImages.length === 0 ? (
            <p className="text-xs text-cx-subtle">No photos shared yet.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {sharedImages.slice(-6).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onPreviewImage(m.media_url, m.media_name)}
                  className="aspect-square rounded-xl overflow-hidden bg-cx-elevated"
                >
                  <img
                    src={m.media_url}
                    alt={m.media_name || "media"}
                    className="w-full h-full object-cover hover:scale-105 transition"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-muted mb-2">
            <FileText className="w-3.5 h-3.5 text-sky-400" />
            Shared Files ({sharedFiles.length})
          </div>
          {sharedFiles.length === 0 ? (
            <p className="text-xs text-cx-subtle">No documents shared yet.</p>
          ) : (
            <div className="space-y-1.5">
              {sharedFiles.slice(-5).map((m) => (
                <a
                  key={m.id}
                  href={m.media_url}
                  target="_blank"
                  rel="noreferrer"
                  className="block px-3 py-2 rounded-xl bg-cx-elevated hover:bg-cx-hover text-xs font-medium truncate transition"
                >
                  {m.media_name || "Document"}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          {(!isGroup || isAdmin) && (
            <>
              <button
                type="button"
                onClick={onClearChat}
                className="w-full py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 dark:text-amber-400 text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <Eraser className="w-4 h-4" />
                Clear Chat History
              </button>
              <button
                type="button"
                onClick={onDeleteChat}
                className="w-full py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <Trash2 className="w-4 h-4" />
                {isGroup ? "Delete Group" : "Delete Chat"}
              </button>
            </>
          )}
          {isGroup ? (
            <button
              type="button"
              onClick={() => handleRemoveMember(currentUserId, true)}
              className="w-full py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" />
              Leave Group
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleBlock}
              className="w-full py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 transition"
            >
              <Ban className="w-4 h-4" />
              {conversation.is_blocked_by_me ? `Unblock ${user?.name}` : `Block ${user?.name}`}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
