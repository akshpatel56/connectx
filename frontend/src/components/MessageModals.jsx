import React, { useMemo, useState } from "react";
import {
  Check,
  CheckCheck,
  Forward,
  Info,
  Languages,
  Pin,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import { formatDateDivider, formatDuration, formatTime } from "../lib/format";

export const TRANSLATE_LANGS = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "gu", label: "Gujarati (ગુજરાતી)" },
  { code: "mr", label: "Marathi (मराठी)" },
  { code: "ta", label: "Tamil (தமிழ்)" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "ar", label: "Arabic" },
];

export function DeleteMessageModal({ message, isMine, onClose, onDeleteForMe, onDeleteForEveryone }) {
  if (!message) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs rounded-3xl bg-cx-panel border border-cx-border shadow-glass p-6 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mb-3">
          <Trash2 className="w-5 h-5" />
        </div>
        <h3 className="text-base font-bold">Delete message?</h3>
        <p className="text-xs text-cx-muted mt-1 leading-relaxed">
          {isMine
            ? "Choose whether to delete this message only for you or for everyone in this chat."
            : "This will remove this message only from your view."}
        </p>

        <div className="mt-5 flex flex-col gap-2">
          {isMine && !message.is_deleted && (
            <button
              type="button"
              onClick={onDeleteForEveryone}
              className="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold transition"
            >
              Delete for everyone
            </button>
          )}
          <button
            type="button"
            onClick={onDeleteForMe}
            className="w-full py-2.5 rounded-xl bg-cx-elevated hover:bg-cx-hover border border-cx-border text-rose-400 text-xs font-semibold transition"
          >
            Delete for me
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-xl text-cx-muted hover:text-cx-ink hover:bg-cx-hover text-xs font-semibold transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function MessageInfoModal({ message, currentUserId, onClose }) {
  if (!message) return null;
  const isMine = message.sender?.id === currentUserId;
  const sentFull = `${formatDateDivider(message.created_at)} at ${formatTime(message.created_at)}`;
  const editedFull = message.edited_at
    ? `${formatDateDivider(message.edited_at)} at ${formatTime(message.edited_at)}`
    : null;

  const preview =
    message.media_type === "image"
      ? message.content || "Photo"
      : message.media_type === "video"
      ? message.content || "Video"
      : message.media_type === "audio"
      ? `Voice note (${formatDuration(message.media_duration)})`
      : message.media_type === "file"
      ? message.media_name || "Document"
      : message.content;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-cx-panel border border-cx-border shadow-glass overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-cx-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-cx-emerald" />
            <h3 className="text-sm font-bold">Message Info</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-2xl bg-cx-out/90 text-[#111b21] dark:text-[#e9edef] px-3.5 py-2.5 text-sm break-words shadow-sm">
            {preview}
          </div>

          <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border text-xs">
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-cx-muted">Sender</span>
              <span className="font-semibold">
                {isMine ? "You" : message.sender?.name || "Unknown"}
              </span>
            </div>
            <div className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-cx-muted">Sent</span>
              <span className="font-medium tabular-nums">{sentFull}</span>
            </div>
            {isMine && (
              <div className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-cx-muted">Status</span>
                <span className="font-semibold flex items-center gap-1">
                  {message.is_read ? (
                    <>
                      <CheckCheck className="w-4 h-4 text-cx-tick" />
                      Read
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-cx-subtle" />
                      Delivered
                    </>
                  )}
                </span>
              </div>
            )}
            {editedFull && (
              <div className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-cx-muted">Edited</span>
                <span className="font-medium tabular-nums">{editedFull}</span>
              </div>
            )}
          </div>

          {(message.is_forwarded || message.is_starred || message.is_pinned) && (
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
              {message.is_forwarded && (
                <span className="px-2.5 py-1 rounded-full bg-cx-elevated border border-cx-border flex items-center gap-1">
                  <Forward className="w-3 h-3 text-cx-emerald" /> Forwarded
                </span>
              )}
              {message.is_starred && (
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 flex items-center gap-1">
                  <Star className="w-3 h-3 fill-current" /> Starred
                </span>
              )}
              {message.is_pinned && (
                <span className="px-2.5 py-1 rounded-full bg-cx-emerald/15 text-cx-emerald flex items-center gap-1">
                  <Pin className="w-3 h-3" /> Pinned
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ForwardMessageModal({ message, conversations, onClose, onForward }) {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [sending, setSending] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const title = c.is_group ? c.name : c.other_user?.name || "";
      const phone = c.is_group ? "" : c.other_user?.phone || "";
      return title.toLowerCase().includes(q) || phone.toLowerCase().includes(q);
    });
  }, [conversations, query]);

  if (!message) return null;

  const toggleId = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSend = async () => {
    if (!selectedIds.length) return;
    setSending(true);
    try {
      await onForward(message.id, selectedIds);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-cx-panel border border-cx-border shadow-glass overflow-hidden animate-slide-up flex flex-col max-h-[82dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-cx-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Forward className="w-4 h-4 text-cx-emerald" />
            <h3 className="text-sm font-bold">Forward message</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-cx-border">
          <div className="relative">
            <Search className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats or groups..."
              className="w-full rounded-xl bg-cx-elevated pl-9 pr-3 py-2 text-xs outline-none border border-transparent focus:border-cx-emerald/50"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto cx-scroll p-2 space-y-0.5 min-h-[160px]">
          {filtered.length === 0 ? (
            <p className="text-xs text-cx-muted text-center py-8">No chats found.</p>
          ) : (
            filtered.map((conv) => {
              const title = conv.is_group ? conv.name : conv.other_user?.name || "Unknown";
              const picked = selectedIds.includes(conv.id);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => toggleId(conv.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-left transition ${
                    picked ? "bg-cx-emerald/15" : "hover:bg-cx-hover"
                  }`}
                >
                  <Avatar user={conv.other_user} conversation={conv} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{title}</div>
                    <div className="text-[11px] text-cx-muted truncate">
                      {conv.is_group
                        ? `${conv.members?.length || 0} members`
                        : conv.other_user?.phone}
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                      picked
                        ? "bg-cx-emerald border-cx-emerald text-white"
                        : "border-cx-border"
                    }`}
                  >
                    {picked && <Check className="w-3 h-3" strokeWidth={3} />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="p-4 border-t border-cx-border flex items-center justify-between gap-2">
          <span className="text-xs text-cx-muted">
            {selectedIds.length} selected
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-cx-elevated hover:bg-cx-hover text-xs font-semibold transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedIds.length || sending}
              onClick={handleSend}
              className="px-4 py-2 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Forward className="w-3.5 h-3.5" />
              {sending ? "Sending..." : "Forward"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TranslateMessageModal({ message, onClose, onSelectLang }) {
  if (!message) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs rounded-3xl bg-cx-panel border border-cx-border shadow-glass overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-cx-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-cx-emerald" />
            <h3 className="text-sm font-bold">Translate message to</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2 grid grid-cols-1 gap-1 max-h-72 overflow-y-auto cx-scroll">
          {TRANSLATE_LANGS.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => onSelectLang(lang.code, lang.label)}
              className="w-full px-3.5 py-2.5 rounded-xl hover:bg-cx-emerald/15 hover:text-cx-emerald text-left text-xs font-semibold transition"
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
