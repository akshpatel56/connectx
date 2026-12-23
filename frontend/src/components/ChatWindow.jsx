import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eraser,
  FileText,
  Film,
  Forward,
  Image as ImageIcon,
  Info,
  Languages,
  Mic,
  MoreHorizontal,
  MoreVertical,
  Paperclip,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  ShieldAlert,
  Smile,
  Star,
  Trash2,
  UploadCloud,
  User,
  Users,
  Video,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import VoiceNotePlayer from "./VoiceNotePlayer";
import {
  DeleteMessageModal,
  ForwardMessageModal,
  MessageInfoModal,
  TranslateMessageModal,
} from "./MessageModals";
import {
  formatBytes,
  formatDateDivider,
  formatDuration,
  formatLastSeen,
  formatTime,
} from "../lib/format";

const QUICK_EMOJIS = [
  "😀", "😂", "😍", "🥳", "😎", "🙏", "👍", "👏",
  "🔥", "❤️", "✨", "🚀", "🎉", "💯", "🤝", "👌",
  "😊", "😅", "🤔", "😢", "😮", "📞", "💬", "⚡",
];

const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🙏"];

const SENDER_COLORS = [
  "text-emerald-400",
  "text-sky-400",
  "text-amber-400",
  "text-fuchsia-400",
  "text-rose-400",
  "text-cyan-400",
];

function getSenderColor(id = 0) {
  return SENDER_COLORS[Math.abs(Number(id) || 0) % SENDER_COLORS.length];
}

function summarizeMedia(msg) {
  if (!msg) return "";
  if (msg.is_deleted) return "This message was deleted";
  if (msg.media_type === "image") return msg.content || "Photo";
  if (msg.media_type === "video") return msg.content || "Video";
  if (msg.media_type === "audio") return `Voice note (${formatDuration(msg.media_duration)})`;
  if (msg.media_type === "file") return msg.media_name || "Document";
  return msg.content || "";
}

export default function ChatWindow({
  conversation,
  conversations = [],
  messages,
  currentUserId,
  typingState,
  onSendText,
  onSendMedia,
  onEditMessage,
  onReactMessage,
  onTypingChange,
  onDeleteMessage,
  onDeleteForMe,
  onToggleStar,
  onTogglePin,
  onForwardMessage,
  onTranslateMessage,
  onClearChat,
  onDeleteChat,
  onStartCall,
  onToggleBlock,
  onToggleInfo,
  onBackMobile,
  onPreviewImage,
  enterToSend = true,
  showReadReceipts = true,
  onToast,
}) {
  const [text, setText] = useState("");
  const [pendingFile, setPendingFile] = useState(null);
  const [pendingPreview, setPendingPreview] = useState(null);
  const [sendingMedia, setSendingMedia] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState(null);
  const [activeMsgMenuId, setActiveMsgMenuId] = useState(null);
  const [showMoreInMenu, setShowMoreInMenu] = useState(false);
  const [deleteModalMsg, setDeleteModalMsg] = useState(null);
  const [infoModalMsg, setInfoModalMsg] = useState(null);
  const [forwardModalMsg, setForwardModalMsg] = useState(null);
  const [translateModalMsg, setTranslateModalMsg] = useState(null);
  const [translations, setTranslations] = useState({});
  const [translatingId, setTranslatingId] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const recordCancelledRef = useRef(false);
  const recordSecondsRef = useRef(0);

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingSentRef = useRef(false);

  const isGroup = Boolean(conversation?.is_group);
  const other = conversation?.other_user;
  const blocked = !isGroup && (conversation?.is_blocked_by_me || conversation?.has_blocked_me);
  const isTyping = Boolean(typingState?.isTyping);

  const clearPendingFile = () => {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingFile(null);
    setPendingPreview(null);
  };

  const stopRecordingInternal = (cancel = false) => {
    recordCancelledRef.current = cancel;
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
    setRecording(false);
    setRecordSeconds(0);
  };

  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery("");
    setShowMenu(false);
    setShowEmoji(false);
    setShowAttach(false);
    setReplyTo(null);
    setEditingMsg(null);
    setReactionPickerMsgId(null);
    setActiveMsgMenuId(null);
    setShowMoreInMenu(false);
    setDeleteModalMsg(null);
    setInfoModalMsg(null);
    setForwardModalMsg(null);
    setTranslateModalMsg(null);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    isTypingSentRef.current = false;
    clearPendingFile();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      stopRecordingInternal(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isTyping, conversation?.id]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        recordCancelledRef.current = true;
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const attachFile = (file) => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      onToast?.("File must be smaller than 20 MB.", "error");
      return;
    }
    setEditingMsg(null);
    setPendingFile(file);
    if (file.type.startsWith("image/")) {
      setPendingPreview(URL.createObjectURL(file));
    } else {
      setPendingPreview(null);
    }
  };

  const handleFilePicked = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setShowAttach(false);
    attachFile(file);
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items || blocked) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          const file = new File([blob], `pasted-${Date.now()}.png`, {
            type: blob.type || "image/png",
          });
          attachFile(file);
          onToast?.("Screenshot attached! Press Send.", "info");
          break;
        }
      }
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!blocked) setDragActive(true);
  };

  const handleDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (blocked) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) attachFile(file);
  };

  const handleStartRecording = async () => {
    if (blocked || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onToast?.("Voice recording is not supported in this browser.", "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recordChunksRef.current = [];
      recordCancelledRef.current = false;
      recordSecondsRef.current = 0;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) recordChunksRef.current.push(evt.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordCancelledRef.current || recordChunksRef.current.length === 0) return;
        const duration = Math.max(1, recordSecondsRef.current);
        const type = recorder.mimeType || "audio/webm";
        const ext = type.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(recordChunksRef.current, { type });
        const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type });
        setSendingMedia(true);
        try {
          await onSendMedia(file, "", replyTo?.id || null, duration);
          setReplyTo(null);
        } finally {
          setSendingMedia(false);
        }
      };

      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      onToast?.("Microphone permission denied.", "error");
    }
  };

  const handleInputChange = (val) => {
    setText(val);
    if (!editingMsg) {
      if (!isTypingSentRef.current && val.trim()) {
        isTypingSentRef.current = true;
        onTypingChange(true);
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        isTypingSentRef.current = false;
        onTypingChange(false);
      }, 1500);
    }
  };

  const startEdit = (msg) => {
    setReplyTo(null);
    clearPendingFile();
    setEditingMsg(msg);
    setText(msg.content || "");
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const startReply = (msg) => {
    setEditingMsg(null);
    setReplyTo(msg);
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (blocked) return;

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (isTypingSentRef.current) {
      isTypingSentRef.current = false;
      onTypingChange(false);
    }

    if (editingMsg) {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (trimmed === editingMsg.content) {
        setEditingMsg(null);
        setText("");
        return;
      }
      await onEditMessage(editingMsg.id, trimmed);
      setEditingMsg(null);
      setText("");
      return;
    }

    if (pendingFile) {
      setSendingMedia(true);
      try {
        await onSendMedia(pendingFile, text.trim(), replyTo?.id || null, 0);
        setText("");
        setReplyTo(null);
        clearPendingFile();
        setShowEmoji(false);
      } finally {
        setSendingMedia(false);
      }
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) return;
    onSendText(trimmed, replyTo);
    setText("");
    setReplyTo(null);
    setShowEmoji(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && enterToSend) {
      e.preventDefault();
      handleSubmit(e);
    }
    if (e.key === "Escape") {
      if (editingMsg) {
        setEditingMsg(null);
        setText("");
      } else if (replyTo) {
        setReplyTo(null);
      }
    }
  };

  const scrollToMessage = (id) => {
    const el = document.getElementById(`cx-msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("ring-2", "ring-cx-emerald");
    setTimeout(() => el.classList.remove("ring-2", "ring-cx-emerald"), 1200);
  };

  const displayedMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        !m.is_deleted &&
        (m.content?.toLowerCase().includes(q) ||
          m.media_name?.toLowerCase().includes(q))
    );
  }, [messages, searchQuery]);

  const grouped = useMemo(() => {
    const items = [];
    let lastDate = null;
    for (const msg of displayedMessages) {
      const label = formatDateDivider(msg.created_at);
      if (label !== lastDate) {
        items.push({ type: "date", key: `date-${msg.id}-${label}`, label });
        lastDate = label;
      }
      items.push({ type: "msg", key: `msg-${msg.id || msg.client_temp_id}`, msg });
    }
    return items;
  }, [displayedMessages]);

  const headerTitle = isGroup ? conversation.name : other?.name || "Unknown";
  const headerSubtitle = useMemo(() => {
    if (isTyping) {
      return isGroup && typingState?.userName
        ? `${typingState.userName} is typing...`
        : "typing...";
    }
    if (isGroup) {
      const names = (conversation.members || []).map((m) => m.user?.name?.split(" ")[0]).filter(Boolean);
      return `${conversation.members?.length || 0} members${names.length ? ` • ${names.slice(0, 4).join(", ")}` : ""}`;
    }
    if (other?.is_online) return "Online";
    return formatLastSeen(other?.last_seen);
  }, [isTyping, isGroup, typingState, conversation.members, other]);

  const groupReactions = (reactions = []) => {
    const map = {};
    for (const r of reactions) {
      if (!map[r.emoji]) map[r.emoji] = { emoji: r.emoji, count: 0, mine: false, users: [] };
      map[r.emoji].count += 1;
      map[r.emoji].users.push(r.user_name);
      if (r.user_id === currentUserId) map[r.emoji].mine = true;
    }
    return Object.values(map);
  };

  return (
    <div
      className="flex flex-col h-full w-full relative overflow-hidden"
      onClick={() => {
        if (reactionPickerMsgId) setReactionPickerMsgId(null);
        if (activeMsgMenuId) {
          setActiveMsgMenuId(null);
          setShowMoreInMenu(false);
        }
        if (showMenu) setShowMenu(false);
        if (showEmoji) setShowEmoji(false);
        if (showAttach) setShowAttach(false);
      }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag-and-drop overlay */}
      {dragActive && (
        <div className="absolute inset-0 z-40 bg-cx-emerald/20 backdrop-blur-sm border-4 border-dashed border-cx-emerald m-3 rounded-3xl flex flex-col items-center justify-center text-white pointer-events-none">
          <div className="w-16 h-16 rounded-2xl bg-cx-emerald flex items-center justify-center shadow-glass mb-3">
            <UploadCloud className="w-8 h-8" />
          </div>
          <p className="text-lg font-bold text-cx-ink bg-cx-panel/90 px-4 py-1.5 rounded-full shadow">
            Drop photo, video or file to send
          </p>
        </div>
      )}

      {/* Header */}
      <header className="min-h-[60px] md:h-[66px] shrink-0 px-2 sm:px-4 bg-cx-panel border-b border-cx-border flex items-center justify-between gap-1.5 sm:gap-2 z-20 cx-safe-top">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackMobile}
            className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center hover:bg-cx-hover text-cx-ink shrink-0"
            aria-label="Back to chats"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onToggleInfo}
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left group flex-1"
          >
            <Avatar user={other} conversation={conversation} size="sm" showStatus={!isGroup} className="sm:hidden" />
            <Avatar user={other} conversation={conversation} size="md" showStatus={!isGroup} className="hidden sm:inline-flex" />
            <div className="min-w-0">
              <div className="text-[14.5px] sm:text-[15px] font-semibold truncate group-hover:text-cx-emerald transition flex items-center gap-1.5">
                {headerTitle}
                {blocked && <Ban className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
              </div>
              <div
                className={`text-[11px] sm:text-[11.5px] truncate ${
                  isTyping || (!isGroup && other?.is_online)
                    ? "text-cx-emerald font-medium"
                    : "text-cx-muted"
                }`}
              >
                {headerSubtitle}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0 relative">
          {!isGroup && (
            <>
              <button
                type="button"
                onClick={() => !blocked && other && onStartCall(other, "video")}
                disabled={blocked}
                title="Start WebRTC Video Call"
                className="w-9 h-9 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-emerald flex items-center justify-center transition disabled:opacity-40"
              >
                <Video className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => !blocked && other && onStartCall(other, "audio")}
                disabled={blocked}
                title="Start WebRTC Voice Call"
                className="h-9 w-9 sm:w-auto sm:px-3 rounded-xl bg-cx-emerald/15 hover:bg-cx-emerald hover:text-white text-cx-emerald text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-40"
              >
                <Phone className="w-4 h-4" />
                <span className="hidden sm:inline">Call</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            title="Search in chat"
            className={`hidden sm:flex w-9 h-9 rounded-xl items-center justify-center transition ${
              searchOpen
                ? "bg-cx-elevated text-cx-emerald"
                : "text-cx-muted hover:bg-cx-hover hover:text-cx-ink"
            }`}
          >
            <Search className="w-[18px] h-[18px]" />
          </button>

          {(!isGroup || conversation.my_role === "admin") && onDeleteChat && (
            <button
              type="button"
              onClick={onDeleteChat}
              title={isGroup ? "Delete group" : "Delete chat"}
              className="hidden sm:flex w-9 h-9 rounded-xl items-center justify-center text-cx-muted hover:bg-rose-500/15 hover:text-rose-400 transition"
            >
              <Trash2 className="w-[17px] h-[17px]" />
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu((v) => !v);
              }}
              title="More options"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-cx-muted hover:bg-cx-hover hover:text-cx-ink transition"
            >
              <MoreVertical className="w-[18px] h-[18px]" />
            </button>
            {showMenu && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-11 w-52 rounded-2xl bg-cx-panel border border-cx-border shadow-glass py-1.5 z-30 animate-fade-in"
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setSearchOpen((v) => !v);
                  }}
                  className="sm:hidden w-full px-3.5 py-2.5 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                >
                  <Search className="w-4 h-4 text-cx-muted" />
                  Search in chat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onToggleInfo();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                >
                  {isGroup ? (
                    <Users className="w-4 h-4 text-cx-muted" />
                  ) : (
                    <User className="w-4 h-4 text-cx-muted" />
                  )}
                  {isGroup ? "Group info & members" : "Contact info"}
                </button>
                {(!isGroup || conversation.my_role === "admin") && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMenu(false);
                        onClearChat();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5 text-amber-500 dark:text-amber-400"
                    >
                      <Eraser className="w-4 h-4" />
                      Clear chat history
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMenu(false);
                        onDeleteChat();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5 text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                      {isGroup ? "Delete group" : "Delete chat"}
                    </button>
                  </>
                )}
                {!isGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onToggleBlock();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5 text-rose-400"
                  >
                    <Ban className="w-4 h-4" />
                    {conversation.is_blocked_by_me ? "Unblock user" : "Block user"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Pinned Message Banner (WhatsApp style) */}
      {(() => {
        const pinned = [...messages]
          .filter((m) => m.is_pinned && !m.is_deleted)
          .sort((a, b) => new Date(b.pinned_at || b.created_at) - new Date(a.pinned_at || a.created_at))[0];
        if (!pinned) return null;
        return (
          <div className="px-3 sm:px-4 py-2 bg-cx-elevated border-b border-cx-border flex items-center gap-2.5 z-10 animate-fade-in">
            <Pin className="w-3.5 h-3.5 text-cx-emerald shrink-0 rotate-45" />
            <button
              type="button"
              onClick={() => scrollToMessage(pinned.id)}
              className="flex-1 min-w-0 text-left"
            >
              <div className="text-[10.5px] font-bold text-cx-emerald">
                Pinned message
              </div>
              <div className="text-xs text-cx-muted truncate">
                {summarizeMedia(pinned)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onTogglePin?.(pinned.id)}
              title="Unpin message"
              className="w-7 h-7 rounded-lg hover:bg-cx-hover flex items-center justify-center text-cx-subtle hover:text-cx-ink shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Collapsible in-chat search */}
      {searchOpen && (
        <div className="px-4 py-2 bg-cx-panel border-b border-cx-border flex items-center gap-2 z-10 animate-fade-in">
          <Search className="w-4 h-4 text-cx-subtle shrink-0" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages or filenames..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <span className="text-[11px] text-cx-muted tabular-nums">
            {searchQuery ? `${displayedMessages.length} found` : ""}
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
            className="text-cx-subtle hover:text-cx-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Messages Canvas */}
      <div className="flex-1 overflow-y-auto cx-scroll cx-chat-wallpaper px-3 sm:px-6 lg:px-10 py-4 space-y-2.5">
        {grouped.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <div className="rounded-2xl bg-cx-panel/85 backdrop-blur border border-cx-border px-5 py-4 max-w-xs shadow-sm">
              <p className="text-sm font-semibold">
                {searchQuery ? "No matching messages" : `Start chatting in ${headerTitle}`}
              </p>
              <p className="text-xs text-cx-muted mt-1">
                {searchQuery
                  ? "Try a different search keyword."
                  : "Send a message, paste/drop a photo, record a voice note, or place a video call."}
              </p>
            </div>
          </div>
        ) : (
          grouped.map((entry) => {
            if (entry.type === "date") {
              return (
                <div key={entry.key} className="flex justify-center my-3">
                  <span className="px-3 py-1 rounded-full bg-cx-panel/90 border border-cx-border text-[11px] font-semibold text-cx-muted shadow-sm backdrop-blur-sm">
                    {entry.label}
                  </span>
                </div>
              );
            }

            const msg = entry.msg;
            const isMine = msg.sender?.id === currentUserId;
            const isDeleted = msg.is_deleted;

            // In-chat Call Log Bubble
            if (msg.media_type === "call") {
              const info = msg.call_info;
              const isVid = info?.call_type === "video";
              const status = info?.status || "missed";
              const isMissed = status === "missed" || status === "rejected" || status === "busy";
              const label =
                status === "ended"
                  ? `${isVid ? "Video" : "Voice"} call • ${formatDuration(info?.duration_seconds || 0)}`
                  : status === "accepted"
                  ? `${isVid ? "Video" : "Voice"} call in progress`
                  : status === "rejected"
                  ? `Declined ${isVid ? "video" : "voice"} call`
                  : status === "busy"
                  ? `Line busy (${isVid ? "video" : "voice"})`
                  : `Missed ${isVid ? "video" : "voice"} call`;

              return (
                <div key={entry.key} className={`flex group items-center gap-1.5 ${isMine ? "justify-end" : "justify-start"}`}>
                  {isMine && msg.id && (
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(msg.id)}
                      title="Delete call log"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-cx-subtle hover:text-white hover:bg-rose-500 sm:opacity-0 sm:group-hover:opacity-100 transition shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => !blocked && other && onStartCall(other, isVid ? "video" : "audio")}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl border shadow-sm transition hover:scale-[1.01] ${
                      isMine
                        ? "bg-cx-out border-cx-border/40 text-[#111b21] dark:text-[#e9edef]"
                        : "bg-cx-in border-cx-border text-cx-ink"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        isMissed
                          ? "bg-rose-500/20 text-rose-400"
                          : "bg-cx-emerald/20 text-cx-emerald"
                      }`}
                    >
                      {isMissed ? (
                        <PhoneMissed className="w-4 h-4" />
                      ) : isVid ? (
                        <Video className="w-4 h-4" />
                      ) : isMine ? (
                        <PhoneOutgoing className="w-4 h-4" />
                      ) : (
                        <PhoneIncoming className="w-4 h-4" />
                      )}
                    </div>
                    <div className="text-left">
                      <div className={`text-xs font-semibold ${isMissed ? "text-rose-400" : ""}`}>
                        {label}
                      </div>
                      <div className="text-[10.5px] opacity-70 tabular-nums">
                        {formatTime(msg.created_at)} &bull; Tap to call back
                      </div>
                    </div>
                  </button>
                </div>
              );
            }

            const reactionGroups = groupReactions(msg.reactions || []);

            return (
              <div
                key={entry.key}
                className={`flex group ${isMine ? "justify-end" : "justify-start"} ${
                  reactionGroups.length ? "mb-3.5" : ""
                }`}
              >
                <div
                  id={msg.id ? `cx-msg-${msg.id}` : undefined}
                  onClick={(e) => {
                    if (isDeleted || !msg.id) return;
                    if (e.target.closest("a,button,video,audio")) return;
                    e.stopPropagation();
                    setReactionPickerMsgId(null);
                    setShowMoreInMenu(false);
                    setActiveMsgMenuId((prev) => (prev === msg.id ? null : msg.id));
                  }}
                  className={`relative max-w-[86%] sm:max-w-[70%] lg:max-w-[60%] rounded-2xl px-3.5 py-2 shadow-sm transition cursor-pointer ${
                    isMine
                      ? "bg-cx-out rounded-tr-sm text-[#111b21] dark:text-[#e9edef]"
                      : "bg-cx-in rounded-tl-sm text-cx-ink border border-cx-border/50"
                  }`}
                >
                  {/* Subtle chevron trigger on hover (desktop) */}
                  {!isDeleted && msg.id && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReactionPickerMsgId(null);
                        setShowMoreInMenu(false);
                        setActiveMsgMenuId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      title="Message options"
                      className={`absolute top-1 right-1 w-6 h-6 rounded-full flex items-center justify-center bg-black/15 dark:bg-black/35 text-current backdrop-blur-sm transition z-10 ${
                        activeMsgMenuId === msg.id
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                      }`}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Full WhatsApp-style Message Action Menu */}
                  {!isDeleted && msg.id && activeMsgMenuId === msg.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute top-7 z-40 w-52 max-w-[calc(100vw-32px)] rounded-2xl bg-cx-panel border border-cx-border shadow-glass py-1.5 text-cx-ink animate-slide-up ${
                        isMine ? "right-0" : "left-0"
                      }`}
                    >
                      {/* Quick Reactions Strip */}
                      <div className="px-2 pb-1.5 mb-1 border-b border-cx-border flex items-center justify-between gap-0.5">
                        {REACTION_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              setActiveMsgMenuId(null);
                              onReactMessage(msg.id, em);
                            }}
                            className="w-6 h-6 rounded-full hover:bg-cx-hover hover:scale-125 flex items-center justify-center text-sm transition"
                          >
                            {em}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveMsgMenuId(null);
                          startReply(msg);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                      >
                        <Reply className="w-4 h-4 text-cx-emerald" />
                        Reply
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveMsgMenuId(null);
                          setForwardModalMsg(msg);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                      >
                        <Forward className="w-4 h-4 text-sky-400" />
                        Forward
                      </button>

                      {msg.content && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(msg.content);
                            setActiveMsgMenuId(null);
                            onToast?.("Copied to clipboard", "success");
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                        >
                          <Copy className="w-4 h-4 text-cx-muted" />
                          Copy
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setActiveMsgMenuId(null);
                          setInfoModalMsg(msg);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                      >
                        <Info className="w-4 h-4 text-cx-muted" />
                        Info
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveMsgMenuId(null);
                          onToggleStar?.(msg.id);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            msg.is_starred ? "text-amber-400 fill-amber-400" : "text-amber-400"
                          }`}
                        />
                        {msg.is_starred ? "Unstar" : "Star"}
                      </button>

                      {isMine && msg.media_type === "text" && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMsgMenuId(null);
                            startEdit(msg);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                        >
                          <Pencil className="w-4 h-4 text-sky-400" />
                          Edit
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setActiveMsgMenuId(null);
                          setDeleteModalMsg(msg);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5 text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>

                      {/* More Submenu Toggle */}
                      <div className="border-t border-cx-border mt-1 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowMoreInMenu((v) => !v)}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium hover:bg-cx-hover flex items-center justify-between gap-2.5"
                        >
                          <span className="flex items-center gap-2.5">
                            <MoreHorizontal className="w-4 h-4 text-cx-muted" />
                            More
                          </span>
                          <ChevronRight
                            className={`w-3.5 h-3.5 text-cx-subtle transition-transform ${
                              showMoreInMenu ? "rotate-90" : ""
                            }`}
                          />
                        </button>

                        {showMoreInMenu && (
                          <div className="bg-cx-elevated/70 py-1 mt-0.5 space-y-0.5 animate-fade-in">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMsgMenuId(null);
                                setShowMoreInMenu(false);
                                onTogglePin?.(msg.id);
                              }}
                              className="w-full pl-8 pr-3.5 py-1.5 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                            >
                              {msg.is_pinned ? (
                                <>
                                  <PinOff className="w-3.5 h-3.5 text-cx-emerald" />
                                  Unpin
                                </>
                              ) : (
                                <>
                                  <Pin className="w-3.5 h-3.5 text-cx-emerald" />
                                  Pin
                                </>
                              )}
                            </button>

                            {msg.content && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMsgMenuId(null);
                                  setShowMoreInMenu(false);
                                  setTranslateModalMsg(msg);
                                }}
                                className="w-full pl-8 pr-3.5 py-1.5 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5"
                              >
                                <Languages className="w-3.5 h-3.5 text-sky-400" />
                                Translate
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setActiveMsgMenuId(null);
                                setShowMoreInMenu(false);
                                setDeleteModalMsg(msg);
                              }}
                              className="w-full pl-8 pr-3.5 py-1.5 text-left text-xs font-medium hover:bg-cx-hover flex items-center gap-2.5 text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Forwarded Label */}
                  {!isDeleted && msg.is_forwarded && (
                    <div className="flex items-center gap-1 text-[10.5px] italic opacity-70 mb-0.5">
                      <Forward className="w-3 h-3" />
                      <span>Forwarded</span>
                    </div>
                  )}

                  {/* Quick Reaction Emoji Bar */}
                  {reactionPickerMsgId === msg.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute -top-12 z-30 flex items-center gap-1 rounded-full bg-cx-panel border border-cx-border shadow-glass px-2 py-1 animate-slide-up ${
                        isMine ? "right-0" : "left-0"
                      }`}
                    >
                      {REACTION_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setReactionPickerMsgId(null);
                            onReactMessage(msg.id, em);
                          }}
                          className="w-7 h-7 rounded-full hover:bg-cx-hover hover:scale-125 flex items-center justify-center text-base transition"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Group Sender Name */}
                  {isGroup && !isMine && !isDeleted && (
                    <div className={`text-[11px] font-bold mb-0.5 ${getSenderColor(msg.sender?.id)}`}>
                      {msg.sender?.name}
                    </div>
                  )}

                  {/* Reply Quote Block */}
                  {!isDeleted && msg.reply_to && (
                    <button
                      type="button"
                      onClick={() => scrollToMessage(msg.reply_to.id)}
                      className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/10 dark:bg-black/25 border-l-[3px] border-cx-emerald hover:bg-black/15 transition"
                    >
                      <div className="text-[10.5px] font-bold text-cx-emerald truncate">
                        {msg.reply_to.sender_id === currentUserId
                          ? "You"
                          : msg.reply_to.sender_name}
                      </div>
                      <div className="text-[11.5px] opacity-80 truncate">
                        {summarizeMedia(msg.reply_to)}
                      </div>
                    </button>
                  )}

                  {isDeleted ? (
                    <div className="flex items-center gap-1.5 text-xs italic opacity-70 pr-12">
                      <Ban className="w-3.5 h-3.5 shrink-0" />
                      <span>This message was deleted</span>
                    </div>
                  ) : (
                    <>
                      {/* Image attachment */}
                      {msg.media_type === "image" && msg.media_url && (
                        <button
                          type="button"
                          onClick={() => onPreviewImage(msg.media_url, msg.media_name)}
                          className="block mb-1.5 rounded-xl overflow-hidden bg-black/10"
                        >
                          <img
                            src={msg.media_url}
                            alt={msg.media_name || "Shared image"}
                            className="max-h-72 w-full object-cover hover:opacity-95 transition"
                            loading="lazy"
                          />
                        </button>
                      )}

                      {/* Video attachment */}
                      {msg.media_type === "video" && msg.media_url && (
                        <video
                          src={msg.media_url}
                          controls
                          preload="metadata"
                          className="max-h-72 w-full rounded-xl mb-1.5 bg-black"
                        />
                      )}

                      {/* Voice Note */}
                      {msg.media_type === "audio" && msg.media_url && (
                        <VoiceNotePlayer
                          url={msg.media_url}
                          duration={msg.media_duration}
                          isMine={isMine}
                        />
                      )}

                      {/* File attachment */}
                      {msg.media_type === "file" && msg.media_url && (
                        <a
                          href={msg.media_url}
                          target="_blank"
                          rel="noreferrer"
                          download={msg.media_name || undefined}
                          className="flex items-center gap-2.5 p-2.5 mb-1.5 rounded-xl bg-black/10 dark:bg-black/25 hover:bg-black/15 transition"
                        >
                          <div className="w-9 h-9 rounded-lg bg-cx-emerald/20 text-cx-emerald flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold truncate">
                              {msg.media_name || "Attachment"}
                            </div>
                            <div className="text-[10.5px] opacity-70 tabular-nums">
                              {formatBytes(msg.media_size)}
                            </div>
                          </div>
                          <Download className="w-4 h-4 shrink-0 opacity-75" />
                        </a>
                      )}

                      {msg.content && (
                        <p className="cx-msg-text text-[14px] leading-relaxed whitespace-pre-wrap break-words pr-4">
                          {msg.content}
                        </p>
                      )}

                      {/* Inline Translation result */}
                      {translatingId === msg.id && (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-black/10 dark:bg-black/25 text-[11px] italic opacity-80">
                          Translating...
                        </div>
                      )}
                      {translations[msg.id] && (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-black/10 dark:bg-black/25 border-l-2 border-sky-400 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-sky-400">
                            <span className="flex items-center gap-1">
                              <Languages className="w-3 h-3" />
                              Translated ({translations[msg.id].label})
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTranslations((prev) => {
                                  const next = { ...prev };
                                  delete next[msg.id];
                                  return next;
                                });
                              }}
                              className="underline opacity-80 hover:opacity-100"
                            >
                              Hide
                            </button>
                          </div>
                          <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                            {translations[msg.id].text}
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {/* Timestamp + pin + star + edited + read receipt */}
                  <div className="mt-1 flex items-center justify-end gap-1 text-[10.5px] opacity-70 tabular-nums select-none">
                    {msg.is_pinned && !isDeleted && (
                      <Pin className="w-3 h-3 text-cx-emerald rotate-45" title="Pinned" />
                    )}
                    {msg.is_starred && !isDeleted && (
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" title="Starred" />
                    )}
                    {msg.is_edited && !isDeleted && (
                      <span className="italic mr-0.5">edited</span>
                    )}
                    <span>{formatTime(msg.created_at)}</span>
                    {isMine && !isDeleted && (
                      msg.pending ? (
                        <span className="text-[9px]">•••</span>
                      ) : showReadReceipts && msg.is_read ? (
                        <CheckCheck className="w-3.5 h-3.5 text-cx-tick" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )
                    )}
                  </div>

                  {/* Reaction Badges */}
                  {reactionGroups.length > 0 && (
                    <div
                      className={`absolute -bottom-3.5 flex items-center gap-1 z-10 ${
                        isMine ? "right-2" : "left-2"
                      }`}
                    >
                      {reactionGroups.map((rg) => (
                        <button
                          key={rg.emoji}
                          type="button"
                          title={rg.users.join(", ")}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReactMessage(msg.id, rg.emoji);
                          }}
                          className={`px-1.5 py-0.5 rounded-full text-[11px] flex items-center gap-0.5 shadow-sm border transition ${
                            rg.mine
                              ? "bg-cx-emerald/20 border-cx-emerald text-cx-ink"
                              : "bg-cx-panel border-cx-border text-cx-ink hover:bg-cx-hover"
                          }`}
                        >
                          <span>{rg.emoji}</span>
                          {rg.count > 1 && (
                            <span className="text-[10px] font-bold tabular-nums">
                              {rg.count}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Typing indicator */}
        {isTyping && (
          <div className="flex justify-start animate-fade-in">
            <div className="bg-cx-in border border-cx-border/50 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm flex items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-cx-emerald typing-dot" />
                <span className="w-2 h-2 rounded-full bg-cx-emerald typing-dot" />
                <span className="w-2 h-2 rounded-full bg-cx-emerald typing-dot" />
              </div>
              {isGroup && typingState?.userName && (
                <span className="text-[11px] text-cx-muted">{typingState.userName}</span>
              )}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Reply / Edit Context Bar */}
      {(replyTo || editingMsg) && (
        <div className="px-4 py-2 bg-cx-elevated border-t border-cx-border flex items-center gap-3 z-20 animate-slide-up">
          <div className="w-1 self-stretch rounded-full bg-cx-emerald" />
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-bold text-cx-emerald flex items-center gap-1">
              {editingMsg ? (
                <>
                  <Pencil className="w-3 h-3" /> Editing message
                </>
              ) : (
                <>
                  <Reply className="w-3 h-3" /> Replying to{" "}
                  {replyTo.sender?.id === currentUserId ? "yourself" : replyTo.sender?.name}
                </>
              )}
            </div>
            <div className="text-xs text-cx-muted truncate">
              {editingMsg ? editingMsg.content : summarizeMedia(replyTo)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setReplyTo(null);
              if (editingMsg) {
                setEditingMsg(null);
                setText("");
              }
            }}
            className="w-7 h-7 rounded-lg hover:bg-cx-hover flex items-center justify-center text-cx-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending file preview bar */}
      {pendingFile && (
        <div className="px-4 py-2.5 bg-cx-elevated border-t border-cx-border flex items-center gap-3 z-20 animate-slide-up">
          {pendingPreview ? (
            <img
              src={pendingPreview}
              alt="Preview"
              className="w-12 h-12 rounded-xl object-cover border border-cx-border"
            />
          ) : pendingFile.type.startsWith("video/") ? (
            <div className="w-12 h-12 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
              <Film className="w-6 h-6" />
            </div>
          ) : (
            <div className="w-12 h-12 rounded-xl bg-cx-emerald/15 text-cx-emerald flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold truncate">{pendingFile.name}</div>
            <div className="text-[11px] text-cx-muted tabular-nums">
              {formatBytes(pendingFile.size)} &bull; Ready to send
            </div>
          </div>
          <button
            type="button"
            onClick={clearPendingFile}
            className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Blocked Banner OR Recording Bar OR Composer */}
      {blocked ? (
        <div className="px-4 py-3.5 bg-cx-panel border-t border-cx-border flex items-center justify-center flex-wrap gap-2 sm:gap-3 text-xs text-cx-muted cx-safe-bottom">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>
            {conversation.is_blocked_by_me
              ? "You blocked this user. Unblock to send messages or call."
              : "You cannot send messages or call this user right now."}
          </span>
          {conversation.is_blocked_by_me && (
            <button
              type="button"
              onClick={onToggleBlock}
              className="px-3 py-1 rounded-lg bg-cx-emerald text-white font-semibold hover:bg-[#029977] transition"
            >
              Unblock
            </button>
          )}
        </div>
      ) : recording ? (
        <div className="px-2.5 sm:px-4 py-2.5 bg-cx-panel border-t border-cx-border flex items-center gap-2 sm:gap-3 z-20 animate-fade-in cx-safe-bottom">
          <button
            type="button"
            onClick={() => stopRecordingInternal(true)}
            title="Cancel recording"
            className="w-10 h-10 rounded-xl bg-rose-500/15 hover:bg-rose-500 text-rose-400 hover:text-white flex items-center justify-center transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <div className="flex-1 flex items-center gap-3 px-4 py-2 rounded-2xl bg-cx-elevated border border-rose-500/30">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
            <span className="text-sm font-semibold tabular-nums">
              {formatDuration(recordSeconds)}
            </span>
            <span className="text-xs text-cx-muted truncate">Recording voice note...</span>
          </div>
          <button
            type="button"
            onClick={() => stopRecordingInternal(false)}
            title="Send voice note"
            className="w-10 h-10 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white flex items-center justify-center shadow-md shadow-emerald-500/20 transition"
          >
            <Send className="w-[18px] h-[18px]" />
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          onClick={(e) => e.stopPropagation()}
          className="px-2 sm:px-4 py-2 bg-cx-panel border-t border-cx-border flex items-end gap-1.5 sm:gap-2 relative z-20 cx-safe-bottom"
        >
          {/* Hidden file pickers */}
          <input ref={imageInputRef} type="file" accept="image/*" onChange={handleFilePicked} className="hidden" />
          <input ref={videoInputRef} type="file" accept="video/*" onChange={handleFilePicked} className="hidden" />
          <input ref={fileInputRef} type="file" onChange={handleFilePicked} className="hidden" />

          {/* Emoji Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowEmoji((v) => !v);
                setShowAttach(false);
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-cx-muted hover:bg-cx-hover hover:text-cx-emerald transition shrink-0"
              title="Emoji"
            >
              <Smile className="w-5 h-5" />
            </button>
            {showEmoji && (
              <div className="absolute bottom-12 left-0 p-2.5 rounded-2xl bg-cx-panel border border-cx-border shadow-glass grid grid-cols-6 gap-1 w-[240px] max-w-[calc(100vw-24px)] animate-slide-up">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setText((prev) => prev + em)}
                    className="w-8 h-8 rounded-lg hover:bg-cx-hover flex items-center justify-center text-lg transition"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Attachment menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowAttach((v) => !v);
                setShowEmoji(false);
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-cx-muted hover:bg-cx-hover hover:text-cx-emerald transition shrink-0"
              title="Attach image, video or file"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            {showAttach && (
              <div className="absolute bottom-12 left-0 w-44 rounded-2xl bg-cx-panel border border-cx-border shadow-glass p-1.5 space-y-1 animate-slide-up">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="w-full px-3 py-2 rounded-xl hover:bg-cx-hover flex items-center gap-2.5 text-xs font-semibold"
                >
                  <ImageIcon className="w-4 h-4 text-emerald-400" />
                  Photo / Image
                </button>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="w-full px-3 py-2 rounded-xl hover:bg-cx-hover flex items-center gap-2.5 text-xs font-semibold"
                >
                  <Film className="w-4 h-4 text-violet-400" />
                  Video Clip
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-3 py-2 rounded-xl hover:bg-cx-hover flex items-center gap-2.5 text-xs font-semibold"
                >
                  <FileText className="w-4 h-4 text-sky-400" />
                  Document / File
                </button>
              </div>
            )}
          </div>

          {/* Message input */}
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              editingMsg
                ? "Edit message..."
                : pendingFile
                ? "Add a caption..."
                : "Message..."
            }
            className="flex-1 min-w-0 max-h-28 min-h-[40px] rounded-2xl bg-cx-elevated border border-cx-border px-3.5 sm:px-4 py-2 text-sm outline-none focus:border-cx-emerald/60 resize-none cx-scroll transition"
          />

          {/* Send or Mic (Voice Note) */}
          {text.trim() || pendingFile || editingMsg ? (
            <button
              type="submit"
              disabled={sendingMedia}
              title={editingMsg ? "Save edit" : "Send message"}
              className="w-10 h-10 rounded-xl bg-cx-emerald hover:bg-[#029977] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/20 transition disabled:opacity-45"
            >
              {editingMsg ? (
                <Check className="w-[18px] h-[18px]" />
              ) : (
                <Send className="w-[18px] h-[18px]" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartRecording}
              disabled={sendingMedia}
              title="Record voice note"
              className="w-10 h-10 rounded-xl bg-cx-emerald hover:bg-[#029977] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/20 transition disabled:opacity-45"
            >
              <Mic className="w-[18px] h-[18px]" />
            </button>
          )}
        </form>
      )}

      {/* WhatsApp Message Action Modals */}
      <DeleteMessageModal
        message={deleteModalMsg}
        isMine={deleteModalMsg?.sender?.id === currentUserId}
        onClose={() => setDeleteModalMsg(null)}
        onDeleteForMe={() => {
          const id = deleteModalMsg?.id;
          setDeleteModalMsg(null);
          if (id) onDeleteForMe?.(id);
        }}
        onDeleteForEveryone={() => {
          const id = deleteModalMsg?.id;
          setDeleteModalMsg(null);
          if (id) onDeleteMessage?.(id);
        }}
      />

      <MessageInfoModal
        message={infoModalMsg}
        currentUserId={currentUserId}
        onClose={() => setInfoModalMsg(null)}
      />

      <ForwardMessageModal
        message={forwardModalMsg}
        conversations={conversations}
        onClose={() => setForwardModalMsg(null)}
        onForward={async (msgId, targetIds) => {
          await onForwardMessage?.(msgId, targetIds);
        }}
      />

      <TranslateMessageModal
        message={translateModalMsg}
        onClose={() => setTranslateModalMsg(null)}
        onSelectLang={async (code, label) => {
          const target = translateModalMsg;
          setTranslateModalMsg(null);
          if (!target) return;
          setTranslatingId(target.id);
          try {
            const res = await onTranslateMessage?.(target.id, code);
            if (res?.translated_text) {
              setTranslations((prev) => ({
                ...prev,
                [target.id]: { text: res.translated_text, label },
              }));
            }
          } finally {
            setTranslatingId(null);
          }
        }}
      />
    </div>
  );
}
