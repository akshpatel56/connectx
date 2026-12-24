import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CircleDashed,
  Lock,
  MessageCircle,
  Phone,
  Search,
  Settings,
  Trash2,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import AuthScreen from "./components/AuthScreen";
import BrandLogo from "./components/BrandLogo";
import CallOverlay from "./components/CallOverlay";
import CallsPanel from "./components/CallsPanel";
import ChatsPanel from "./components/ChatsPanel";
import ChatWindow from "./components/ChatWindow";
import ContactInfoDrawer from "./components/ContactInfoDrawer";
import ContactsPanel from "./components/ContactsPanel";
import CreateGroupModal from "./components/CreateGroupModal";
import CreateStatusModal from "./components/CreateStatusModal";
import MediaLightbox from "./components/MediaLightbox";
import ProfilePanel from "./components/ProfilePanel";
import SettingsPanel from "./components/SettingsPanel";
import SidebarRail from "./components/SidebarRail";
import StatusPanel from "./components/StatusPanel";
import StatusViewerModal from "./components/StatusViewerModal";
import { useConnectXSocket } from "./hooks/useConnectXSocket";
import { useWebRTCCall } from "./hooks/useWebRTCCall";
import {
  api,
  clearSession,
  getAccessToken,
  getStoredUser,
  setSession,
  updateStoredUser,
} from "./lib/api";
import { playMessageSound } from "./lib/sound";

export default function App() {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getAccessToken());
  const [theme, setTheme] = useState(() => localStorage.getItem("connectx_theme") || "dark");
  const [soundEnabled, setSoundEnabled] = useState(
    () => localStorage.getItem("connectx_sound") !== "false"
  );
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "denied"
  );
  const [chatPrefs, setChatPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("connectx_chat_prefs") || "{}");
      return {
        wallpaper: saved.wallpaper || "default",
        fontSize: saved.fontSize || "md",
        readReceipts: saved.readReceipts !== false,
        enterToSend: saved.enterToSend !== false,
      };
    } catch {
      return { wallpaper: "default", fontSize: "md", readReceipts: true, enterToSend: true };
    }
  });

  const [activeTab, setActiveTab] = useState("chats");
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [typingMap, setTypingMap] = useState({});
  const [calls, setCalls] = useState([]);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [myStatuses, setMyStatuses] = useState([]);
  const [contactStatuses, setContactStatuses] = useState([]);
  const [showCreateStatus, setShowCreateStatus] = useState(false);
  const [viewingStatus, setViewingStatus] = useState(null); // { group, isMine }
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [deleteTargetConv, setDeleteTargetConv] = useState(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const activeConvIdRef = useRef(activeConvId);
  const userRef = useRef(user);
  const soundEnabledRef = useRef(soundEnabled);
  const signalHandlerRef = useRef(null);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    localStorage.setItem("connectx_sound", String(soundEnabled));
  }, [soundEnabled]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("connectx_theme", theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-wallpaper", chatPrefs.wallpaper || "default");
    root.setAttribute("data-font-size", chatPrefs.fontSize || "md");
    localStorage.setItem("connectx_chat_prefs", JSON.stringify(chatPrefs));
  }, [chatPrefs]);

  const updateChatPrefs = useCallback((patch) => {
    setChatPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const pushToast = useCallback((message, type = "info") => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const handleLogout = useCallback(() => {
    clearSession();
    setUser(null);
    setToken(null);
    setConversations([]);
    setActiveConvId(null);
    setMessagesByConv({});
    setCalls([]);
    setBlockedUsers([]);
    setShowInfoDrawer(false);
    setShowCreateGroup(false);
    setMobileShowChat(false);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => handleLogout();
    window.addEventListener("connectx:unauthorized", onUnauthorized);
    return () => window.removeEventListener("connectx:unauthorized", onUnauthorized);
  }, [handleLogout]);

  const loadConversations = useCallback(async () => {
    try {
      const data = await api.getConversations();
      setConversations(data);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadCalls = useCallback(async () => {
    try {
      const data = await api.getCalls();
      setCalls(data);
    } catch {
      // ignore
    }
  }, []);

  const loadBlocked = useCallback(async () => {
    try {
      const data = await api.getBlocked();
      setBlockedUsers(data);
    } catch {
      // ignore
    }
  }, []);

  const loadStatuses = useCallback(async () => {
    try {
      const data = await api.getStatuses();
      setMyStatuses(data.my_statuses || []);
      setContactStatuses(data.contact_statuses || []);
    } catch {
      // ignore
    }
  }, []);

  const loadMessages = useCallback(
    async (convId) => {
      try {
        const data = await api.getMessages(convId);
        setMessagesByConv((prev) => ({ ...prev, [convId]: data }));
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
        );
      } catch (err) {
        pushToast(err.message || "Failed to load messages.", "error");
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (!token) return;
    api
      .me()
      .then((me) => {
        setUser(me);
        updateStoredUser(me);
      })
      .catch(() => {});
    loadConversations();
    loadCalls();
    loadBlocked();
    loadStatuses();
  }, [token, loadConversations, loadCalls, loadBlocked, loadStatuses]);

  const handleWsEvent = useCallback(
    (data) => {
      const type = data.type;

      if (type?.startsWith("call.")) {
        signalHandlerRef.current?.(data);
        return;
      }

      if (type === "user.presence") {
        setConversations((prev) =>
          prev.map((conv) => {
            if (!conv.is_group && conv.other_user?.id === data.user_id) {
              return {
                ...conv,
                other_user: {
                  ...conv.other_user,
                  is_online: data.is_online,
                  last_seen: data.last_seen,
                },
              };
            }
            if (conv.is_group && conv.members?.length) {
              return {
                ...conv,
                members: conv.members.map((m) =>
                  m.user?.id === data.user_id
                    ? {
                        ...m,
                        user: {
                          ...m.user,
                          is_online: data.is_online,
                          last_seen: data.last_seen,
                        },
                      }
                    : m
                ),
              };
            }
            return conv;
          })
        );
        return;
      }

      if (type === "chat.typing") {
        setTypingMap((prev) => ({
          ...prev,
          [data.conversation_id]: {
            isTyping: Boolean(data.is_typing),
            userName: data.user_name || "",
          },
        }));
        return;
      }

      if (type === "chat.read") {
        const idSet = new Set(data.message_ids || []);
        setMessagesByConv((prev) => {
          const list = prev[data.conversation_id];
          if (!list) return prev;
          return {
            ...prev,
            [data.conversation_id]: list.map((m) =>
              idSet.has(m.id) ? { ...m, is_read: true } : m
            ),
          };
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === data.conversation_id && c.last_message && idSet.has(c.last_message.id)
              ? { ...c, last_message: { ...c.last_message, is_read: true } }
              : c
          )
        );
        return;
      }

      if (type === "chat.updated") {
        const msg = data.message;
        const convId = msg.conversation;
        setMessagesByConv((prev) => {
          const list = prev[convId];
          if (!list) return prev;
          return {
            ...prev,
            [convId]: list.map((m) =>
              m.id === msg.id ? { ...msg, is_starred: m.is_starred } : m
            ),
          };
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId && c.last_message?.id === msg.id
              ? { ...c, last_message: msg }
              : c
          )
        );
        return;
      }

      if (type === "chat.reaction") {
        setMessagesByConv((prev) => {
          const list = prev[data.conversation_id];
          if (!list) return prev;
          return {
            ...prev,
            [data.conversation_id]: list.map((m) =>
              m.id === data.message_id ? { ...m, reactions: data.reactions || [] } : m
            ),
          };
        });
        return;
      }

      if (type === "chat.deleted") {
        setMessagesByConv((prev) => {
          const list = prev[data.conversation_id];
          if (!list) return prev;
          return {
            ...prev,
            [data.conversation_id]: list.map((m) =>
              m.id === data.message_id
                ? {
                    ...m,
                    is_deleted: true,
                    content: "This message was deleted",
                    media_url: null,
                    reactions: [],
                  }
                : m
            ),
          };
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === data.conversation_id && c.last_message?.id === data.message_id
              ? {
                  ...c,
                  last_message: {
                    ...c.last_message,
                    is_deleted: true,
                    content: "This message was deleted",
                  },
                }
              : c
          )
        );
        return;
      }

      if (type === "chat.cleared") {
        setMessagesByConv((prev) => ({
          ...prev,
          [data.conversation_id]: [],
        }));
        setConversations((prev) =>
          prev.map((c) =>
            c.id === data.conversation_id
              ? { ...c, last_message: null, unread_count: 0 }
              : c
          )
        );
        return;
      }

      if (type === "conversation.deleted") {
        const deletedId = data.conversation_id;
        setConversations((prev) => prev.filter((c) => c.id !== deletedId));
        setMessagesByConv((prev) => {
          const next = { ...prev };
          delete next[deletedId];
          return next;
        });
        if (activeConvIdRef.current === deletedId) {
          setActiveConvId(null);
          setShowInfoDrawer(false);
          setMobileShowChat(false);
        }
        return;
      }

      if (type === "conversation.updated") {
        loadConversations();
        return;
      }

      if (type === "user.block") {
        loadConversations();
        loadBlocked();
        return;
      }

      if (type === "error") {
        pushToast(data.message || "Something went wrong.", "error");
        return;
      }

      if (type === "chat.message") {
        const msg = data.message;
        const convId = msg.conversation;
        const myId = userRef.current?.id;
        const isMine = msg.sender?.id === myId;
        const isCurrentChat = activeConvIdRef.current === convId;

        setMessagesByConv((prev) => {
          const existing = prev[convId] || [];
          if (data.client_temp_id) {
            const idx = existing.findIndex(
              (m) => m.client_temp_id === data.client_temp_id
            );
            if (idx !== -1) {
              const next = [...existing];
              next[idx] = msg;
              return { ...prev, [convId]: next };
            }
          }
          if (existing.some((m) => m.id === msg.id)) return prev;
          return { ...prev, [convId]: [...existing, msg] };
        });

        setConversations((prev) => {
          const exists = prev.some((c) => c.id === convId);
          if (!exists) {
            loadConversations();
            return prev;
          }
          const updated = prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  last_message: msg,
                  updated_at: msg.created_at,
                  unread_count:
                    isMine || isCurrentChat || msg.media_type === "call"
                      ? 0
                      : (c.unread_count || 0) + 1,
                }
              : c
          );
          return updated.sort(
            (a, b) => new Date(b.updated_at) - new Date(a.updated_at)
          );
        });

        if (!isMine && msg.media_type !== "call") {
          if (soundEnabledRef.current) playMessageSound();
          if (isCurrentChat) {
            wsSendRef.current?.({ type: "chat.read", conversation_id: convId });
          } else {
            const preview =
              msg.media_type === "image"
                ? "Sent a photo"
                : msg.media_type === "video"
                ? "Sent a video"
                : msg.media_type === "audio"
                ? "Sent a voice note"
                : msg.media_type === "file"
                ? `Sent ${msg.media_name || "a file"}`
                : msg.content;
            pushToast(`${msg.sender?.name || "New message"}: ${preview}`, "info");
            if (
              typeof Notification !== "undefined" &&
              Notification.permission === "granted" &&
              document.hidden
            ) {
              new Notification(msg.sender?.name || "ConnectX Message", {
                body: preview,
              });
            }
          }
        }
      }
    },
    [loadBlocked, loadConversations, pushToast]
  );

  const { send: wsSend, status: wsStatus } = useConnectXSocket(token, handleWsEvent);
  const wsSendRef = useRef(wsSend);
  useEffect(() => {
    wsSendRef.current = wsSend;
  }, [wsSend]);

  const {
    callState,
    audioBlocked,
    micWarning,
    enableRemoteAudio,
    remoteAudioRef,
    remoteVideoRef,
    localVideoRef,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    toggleMinimize,
    handleSignal,
  } = useWebRTCCall({
    sendSignal: wsSend,
    soundEnabled,
    onCallHistoryChanged: loadCalls,
    onToast: pushToast,
  });

  useEffect(() => {
    signalHandlerRef.current = handleSignal;
  }, [handleSignal]);

  const handleAuthenticated = (authedUser, tokens) => {
    setSession(authedUser, tokens);
    setUser(authedUser);
    setToken(tokens.access);
    setActiveTab("chats");
    pushToast(`Welcome, ${authedUser.name}!`, "success");
  };

  const handleSelectConversation = useCallback(
    (convId) => {
      setActiveConvId(convId);
      setMobileShowChat(true);
      setShowInfoDrawer(false);
      loadMessages(convId);
    },
    [loadMessages]
  );

  const handleStartChat = useCallback(
    async (payload) => {
      try {
        const conv = payload?.id ? payload : await api.startConversation(payload);
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === conv.id);
          return exists ? prev : [conv, ...prev];
        });
        setActiveTab("chats");
        setActiveConvId(conv.id);
        setMobileShowChat(true);
        loadMessages(conv.id);
      } catch (err) {
        pushToast(err.message || "Could not start chat.", "error");
      }
    },
    [loadMessages, pushToast]
  );

  const handleSendText = useCallback(
    (content, replyToMsg = null) => {
      if (!activeConvId || !user) return;
      const tempId = `temp-${Date.now()}-${Math.random()}`;
      const optimistic = {
        client_temp_id: tempId,
        conversation: activeConvId,
        sender: user,
        content,
        media_type: "text",
        reply_to: replyToMsg
          ? {
              id: replyToMsg.id,
              sender_id: replyToMsg.sender?.id,
              sender_name: replyToMsg.sender?.name,
              content: replyToMsg.content,
              media_type: replyToMsg.media_type,
              media_name: replyToMsg.media_name,
              is_deleted: replyToMsg.is_deleted,
            }
          : null,
        reactions: [],
        is_read: false,
        is_edited: false,
        is_deleted: false,
        pending: true,
        created_at: new Date().toISOString(),
      };
      setMessagesByConv((prev) => ({
        ...prev,
        [activeConvId]: [...(prev[activeConvId] || []), optimistic],
      }));
      const sent = wsSend({
        type: "chat.send",
        conversation_id: activeConvId,
        content,
        reply_to_id: replyToMsg?.id || null,
        client_temp_id: tempId,
      });
      if (!sent) {
        const fd = new FormData();
        fd.append("content", content);
        if (replyToMsg?.id) fd.append("reply_to_id", String(replyToMsg.id));
        api
          .sendMediaMessage(activeConvId, fd)
          .then((saved) => {
            setMessagesByConv((prev) => ({
              ...prev,
              [activeConvId]: (prev[activeConvId] || []).map((m) =>
                m.client_temp_id === tempId ? saved : m
              ),
            }));
          })
          .catch((err) => pushToast(err.message, "error"));
      }
    },
    [activeConvId, user, wsSend, pushToast]
  );

  const handleSendMedia = useCallback(
    async (file, caption, replyToId = null, duration = 0) => {
      if (!activeConvId) return;
      const fd = new FormData();
      fd.append("media", file);
      if (caption) fd.append("content", caption);
      if (replyToId) fd.append("reply_to_id", String(replyToId));
      if (duration > 0) fd.append("media_duration", String(Math.round(duration)));
      try {
        await api.sendMediaMessage(activeConvId, fd);
      } catch (err) {
        pushToast(err.message || "Failed to upload media.", "error");
        throw err;
      }
    },
    [activeConvId, pushToast]
  );

  const handleEditMessage = useCallback(
    async (messageId, content) => {
      try {
        await api.editMessage(messageId, content);
      } catch (err) {
        pushToast(err.message || "Could not edit message.", "error");
      }
    },
    [pushToast]
  );

  const handleReactMessage = useCallback(
    async (messageId, emoji) => {
      try {
        await api.reactMessage(messageId, emoji);
      } catch (err) {
        pushToast(err.message || "Could not react to message.", "error");
      }
    },
    [pushToast]
  );

  const handleTypingChange = useCallback(
    (isTyping) => {
      if (!activeConvId) return;
      wsSend({
        type: "chat.typing",
        conversation_id: activeConvId,
        is_typing: isTyping,
      });
    },
    [activeConvId, wsSend]
  );

  const handleDeleteMessage = useCallback(
    async (messageId) => {
      try {
        await api.deleteMessage(messageId);
        pushToast("Message deleted for everyone", "info");
      } catch (err) {
        pushToast(err.message || "Could not delete message.", "error");
      }
    },
    [pushToast]
  );

  const handleDeleteForMe = useCallback(
    async (messageId) => {
      try {
        await api.deleteForMe(messageId);
        setMessagesByConv((prev) => {
          if (!activeConvId) return prev;
          return {
            ...prev,
            [activeConvId]: (prev[activeConvId] || []).filter((m) => m.id !== messageId),
          };
        });
        pushToast("Message deleted for you", "info");
      } catch (err) {
        pushToast(err.message || "Could not delete message.", "error");
      }
    },
    [activeConvId, pushToast]
  );

  const handleToggleStar = useCallback(
    async (messageId) => {
      try {
        const res = await api.toggleStarMessage(messageId);
        setMessagesByConv((prev) => {
          if (!activeConvId) return prev;
          return {
            ...prev,
            [activeConvId]: (prev[activeConvId] || []).map((m) =>
              m.id === messageId ? { ...m, is_starred: res.is_starred } : m
            ),
          };
        });
        pushToast(res.is_starred ? "Message starred" : "Star removed", "success");
      } catch (err) {
        pushToast(err.message || "Could not star message.", "error");
      }
    },
    [activeConvId, pushToast]
  );

  const handleTogglePin = useCallback(
    async (messageId) => {
      try {
        const updated = await api.togglePinMessage(messageId);
        setMessagesByConv((prev) => {
          if (!activeConvId) return prev;
          return {
            ...prev,
            [activeConvId]: (prev[activeConvId] || []).map((m) =>
              m.id === messageId ? updated : m
            ),
          };
        });
        pushToast(updated.is_pinned ? "Message pinned" : "Message unpinned", "success");
      } catch (err) {
        pushToast(err.message || "Could not pin message.", "error");
      }
    },
    [activeConvId, pushToast]
  );

  const handleForwardMessage = useCallback(
    async (messageId, targetConvIds) => {
      try {
        const res = await api.forwardMessage(messageId, targetConvIds);
        pushToast(
          `Forwarded to ${res.forwarded_count} chat${res.forwarded_count === 1 ? "" : "s"}`,
          "success"
        );
      } catch (err) {
        pushToast(err.message || "Could not forward message.", "error");
      }
    },
    [pushToast]
  );

  const handleTranslateMessage = useCallback(
    async (messageId, targetLang) => {
      try {
        return await api.translateMessage(messageId, targetLang);
      } catch (err) {
        pushToast(err.message || "Translation unavailable.", "error");
        return null;
      }
    },
    [pushToast]
  );

  const handleConfirmClearChat = useCallback(async () => {
    if (!activeConvId) return;
    setClearingChat(true);
    try {
      await api.clearConversation(activeConvId);
      setMessagesByConv((prev) => ({ ...prev, [activeConvId]: [] }));
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? { ...c, last_message: null, unread_count: 0 }
            : c
        )
      );
      setConfirmClearChat(false);
      pushToast("Chat history cleared", "success");
    } catch (err) {
      pushToast(err.message || "Could not clear chat history.", "error");
    } finally {
      setClearingChat(false);
    }
  }, [activeConvId, pushToast]);

  const handleConfirmDeleteChat = useCallback(async () => {
    const targetId = deleteTargetConv?.id;
    if (!targetId) return;
    setDeletingChat(true);
    try {
      await api.deleteConversation(targetId);
      setConversations((prev) => prev.filter((c) => c.id !== targetId));
      setMessagesByConv((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      if (activeConvIdRef.current === targetId) {
        setActiveConvId(null);
        setShowInfoDrawer(false);
        setMobileShowChat(false);
      }
      setDeleteTargetConv(null);
      pushToast("Chat deleted", "success");
    } catch (err) {
      pushToast(err.message || "Could not delete chat.", "error");
    } finally {
      setDeletingChat(false);
    }
  }, [deleteTargetConv, pushToast]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const handleToggleBlockActive = useCallback(async () => {
    if (!activeConversation?.other_user) return;
    const target = activeConversation.other_user;
    try {
      if (activeConversation.is_blocked_by_me) {
        await api.unblockUser(target.id);
        pushToast(`Unblocked ${target.name}`, "success");
      } else {
        await api.blockUser(target.id);
        pushToast(`Blocked ${target.name}`, "info");
      }
      await loadConversations();
      await loadBlocked();
    } catch (err) {
      pushToast(err.message, "error");
    }
  }, [activeConversation, loadBlocked, loadConversations, pushToast]);

  const handleDeleteCall = useCallback(
    async (callId) => {
      try {
        await api.deleteCall(callId);
        setCalls((prev) => prev.filter((c) => c.id !== callId));
        pushToast("Call removed from history", "info");
      } catch (err) {
        pushToast(err.message || "Could not delete call.", "error");
      }
    },
    [pushToast]
  );

  const handleClearCalls = useCallback(async () => {
    try {
      await api.clearCalls();
      setCalls([]);
      pushToast("Call history cleared", "success");
    } catch (err) {
      pushToast(err.message || "Could not clear call history.", "error");
    }
  }, [pushToast]);

  const handleUnblock = useCallback(
    async (userId) => {
      try {
        await api.unblockUser(userId);
        pushToast("User unblocked", "success");
        loadBlocked();
        loadConversations();
      } catch (err) {
        pushToast(err.message, "error");
      }
    },
    [loadBlocked, loadConversations, pushToast]
  );

  const handleGroupCreated = useCallback(
    (group) => {
      setConversations((prev) => [group, ...prev.filter((c) => c.id !== group.id)]);
      setActiveTab("chats");
      setActiveConvId(group.id);
      setMobileShowChat(true);
      loadMessages(group.id);
    },
    [loadMessages]
  );

  const handleEnableNotifications = async () => {
    if (typeof Notification === "undefined") {
      pushToast("Browser notifications are not supported.", "error");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === "granted") {
      pushToast("Desktop alerts enabled!", "success");
    }
  };

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [conversations]
  );

  const missedCallsCount = useMemo(
    () =>
      calls.filter(
        (c) => c.receiver?.id === user?.id && (c.status === "missed" || c.status === "rejected")
      ).length,
    [calls, user?.id]
  );

  const hasUnseenStatus = useMemo(
    () => contactStatuses.some((g) => g.has_unseen),
    [contactStatuses]
  );

  const handleMarkStatusViewed = useCallback(async (statusId) => {
    try {
      await api.markStatusViewed(statusId);
      setContactStatuses((prev) =>
        prev.map((g) => {
          const updated = g.statuses.map((s) =>
            s.id === statusId ? { ...s, is_viewed: true } : s
          );
          return {
            ...g,
            statuses: updated,
            has_unseen: updated.some((s) => !s.is_viewed),
          };
        })
      );
    } catch {
      // ignore
    }
  }, []);

  const handleDeleteStatus = useCallback(
    async (statusId) => {
      try {
        await api.deleteStatus(statusId);
        setMyStatuses((prev) => {
          const next = prev.filter((s) => s.id !== statusId);
          setViewingStatus((v) =>
            v && v.isMine
              ? next.length > 0
                ? { ...v, group: { ...v.group, statuses: next } }
                : null
              : v
          );
          return next;
        });
        pushToast("Status deleted", "info");
      } catch (err) {
        pushToast(err.message || "Could not delete status.", "error");
      }
    },
    [pushToast]
  );

  if (!token || !user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-cx-app text-cx-ink">
      {/* Remote WebRTC audio stream (use opacity-0 instead of display:none so mobile browsers play audio reliably) */}
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        className="fixed -left-[9999px] w-px h-px opacity-0 pointer-events-none"
      />

      {/* Main 3-column shell */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <SidebarRail
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            setMobileShowChat(false);
          }}
          unreadTotal={unreadTotal}
          missedCalls={missedCallsCount}
          hasUnseenStatus={hasUnseenStatus}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          user={user}
          wsStatus={wsStatus}
        />

        {/* Secondary Sidebar Panel */}
        <section
          className={`${
            mobileShowChat ? "hidden md:flex" : "flex"
          } flex-col w-full md:w-[340px] lg:w-[372px] shrink-0 h-full bg-cx-panel border-r border-cx-border`}
        >
          {wsStatus === "disconnected" && (
            <div className="px-4 py-1.5 bg-amber-500/15 border-b border-amber-500/25 text-[11px] font-medium text-amber-500 dark:text-amber-300 flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Reconnecting real-time server...</span>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-hidden">
            {activeTab === "chats" && (
              <ChatsPanel
                conversations={conversations}
                activeConvId={activeConvId}
                onSelectConversation={handleSelectConversation}
                currentUserId={user.id}
                typingMap={typingMap}
                onOpenContacts={() => setActiveTab("contacts")}
                onOpenCreateGroup={() => setShowCreateGroup(true)}
                onRequestDeleteChat={(conv) => setDeleteTargetConv(conv)}
              />
            )}
            {activeTab === "status" && (
              <StatusPanel
                user={user}
                myStatuses={myStatuses}
                contactStatuses={contactStatuses}
                onOpenCreate={() => setShowCreateStatus(true)}
                onViewGroup={(group, isMine) => setViewingStatus({ group, isMine })}
              />
            )}
            {activeTab === "contacts" && (
              <ContactsPanel
                onStartChat={handleStartChat}
                onCallUser={startCall}
                onToast={pushToast}
              />
            )}
            {activeTab === "calls" && (
              <CallsPanel
                calls={calls}
                currentUserId={user.id}
                onCallUser={startCall}
                onDeleteCall={handleDeleteCall}
                onClearCalls={handleClearCalls}
              />
            )}
            {activeTab === "profile" && (
              <ProfilePanel
                user={user}
                onUserUpdated={(updated) => {
                  setUser(updated);
                  updateStoredUser(updated);
                }}
                onLogout={handleLogout}
                onToast={pushToast}
              />
            )}
            {activeTab === "settings" && (
              <SettingsPanel
                user={user}
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
                soundEnabled={soundEnabled}
                onToggleSound={() => setSoundEnabled((v) => !v)}
                blockedUsers={blockedUsers}
                onUnblock={handleUnblock}
                onLogout={handleLogout}
                onEnableNotifications={handleEnableNotifications}
                notifPermission={notifPermission}
                onOpenProfile={() => setActiveTab("profile")}
                chatPrefs={chatPrefs}
                onUpdateChatPrefs={updateChatPrefs}
                conversationsCount={conversations.length}
                callsCount={calls.length}
                onClearCalls={handleClearCalls}
                onJumpToChat={(convId) => {
                  setActiveTab("chats");
                  handleSelectConversation(convId);
                }}
                onToast={pushToast}
              />
            )}
          </div>

          {/* Mobile bottom nav */}
          <nav className="md:hidden min-h-[58px] border-t border-cx-border bg-cx-rail grid grid-cols-5 shrink-0 cx-safe-bottom">
            {[
              { id: "chats", label: "Chats", icon: MessageCircle, badge: unreadTotal },
              { id: "status", label: "Status", icon: CircleDashed, dot: hasUnseenStatus },
              { id: "calls", label: "Calls", icon: Phone, badge: missedCallsCount },
              { id: "contacts", label: "Contacts", icon: Users, badge: 0 },
              { id: "settings", label: "More", icon: Settings, badge: 0 },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold transition ${
                    active ? "text-cx-emerald" : "text-cx-muted"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="absolute top-1 left-1/2 translate-x-1 min-w-[16px] h-4 px-1 rounded-full bg-cx-emerald text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                  {item.dot && (
                    <span className="absolute top-1.5 left-1/2 translate-x-2 w-2 h-2 rounded-full bg-[#25D366]" />
                  )}
                </button>
              );
            })}
          </nav>
        </section>

        {/* Main Chat Canvas */}
        <main
          className={`${
            mobileShowChat ? "flex" : "hidden md:flex"
          } flex-1 min-w-0 h-full overflow-hidden`}
        >
          {activeConversation ? (
            <>
              <div className="flex-1 min-w-0 h-full">
                <ChatWindow
                  conversation={activeConversation}
                  conversations={conversations}
                  messages={messagesByConv[activeConversation.id] || []}
                  currentUserId={user.id}
                  typingState={typingMap[activeConversation.id]}
                  onSendText={handleSendText}
                  onSendMedia={handleSendMedia}
                  onEditMessage={handleEditMessage}
                  onReactMessage={handleReactMessage}
                  onTypingChange={handleTypingChange}
                  onDeleteMessage={handleDeleteMessage}
                  onDeleteForMe={handleDeleteForMe}
                  onToggleStar={handleToggleStar}
                  onTogglePin={handleTogglePin}
                  onForwardMessage={handleForwardMessage}
                  onTranslateMessage={handleTranslateMessage}
                  onClearChat={() => setConfirmClearChat(true)}
                  onDeleteChat={() => setDeleteTargetConv(activeConversation)}
                  onStartCall={startCall}
                  onToggleBlock={handleToggleBlockActive}
                  onToggleInfo={() => setShowInfoDrawer((v) => !v)}
                  onBackMobile={() => setMobileShowChat(false)}
                  onPreviewImage={(url, name) => setLightboxMedia({ url, name })}
                  enterToSend={chatPrefs.enterToSend}
                  showReadReceipts={chatPrefs.readReceipts}
                  onToast={pushToast}
                />
              </div>

              {showInfoDrawer && (
                <ContactInfoDrawer
                  conversation={activeConversation}
                  messages={messagesByConv[activeConversation.id] || []}
                  currentUserId={user.id}
                  onClose={() => setShowInfoDrawer(false)}
                  onStartCall={startCall}
                  onToggleBlock={handleToggleBlockActive}
                  onClearChat={() => setConfirmClearChat(true)}
                  onDeleteChat={() => setDeleteTargetConv(activeConversation)}
                  onPreviewImage={(url, name) => setLightboxMedia({ url, name })}
                  onGroupChanged={(left) => {
                    if (left) setActiveConvId(null);
                    loadConversations();
                  }}
                  onToast={pushToast}
                />
              )}
            </>
          ) : (
            <div className="flex-1 h-full flex flex-col items-center justify-center p-8 text-center bg-cx-chat relative overflow-hidden">
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-[28rem] h-[28rem] rounded-full bg-cx-emerald/10 blur-3xl" />
              </div>
              <div className="relative z-10 max-w-md flex flex-col items-center">
                <BrandLogo size={68} className="mb-6" />
                <h2 className="text-3xl font-bold tracking-tight">ConnectX Web</h2>
                <p className="mt-2.5 text-sm text-cx-muted leading-relaxed">
                  Real-time chats &amp; groups, replies, reactions, voice notes, drag-and-drop
                  media, and peer-to-peer WebRTC voice &amp; video calls.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("contacts")}
                    className="px-4 py-2.5 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition"
                  >
                    <Search className="w-4 h-4" />
                    Search by Phone
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateGroup(true)}
                    className="px-4 py-2.5 rounded-xl bg-cx-panel border border-cx-border hover:bg-cx-hover text-xs font-semibold flex items-center gap-2 transition"
                  >
                    <Users className="w-4 h-4 text-cx-emerald" />
                    New Group Chat
                  </button>
                </div>

                <div className="mt-10 inline-flex items-center gap-2 text-[11.5px] text-cx-subtle">
                  <Lock className="w-3.5 h-3.5 text-cx-emerald" />
                  <span>JWT auth &bull; WebSocket real-time &bull; WebRTC voice &amp; video</span>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Create Status Modal */}
      <CreateStatusModal
        open={showCreateStatus}
        onClose={() => setShowCreateStatus(false)}
        onCreated={loadStatuses}
        onToast={pushToast}
      />

      {/* Full-Screen Status Viewer */}
      <StatusViewerModal
        group={viewingStatus?.group}
        isMine={Boolean(viewingStatus?.isMine)}
        onClose={() => setViewingStatus(null)}
        onViewed={handleMarkStatusViewed}
        onDelete={handleDeleteStatus}
        onReply={(statusUser) => handleStartChat({ user_id: statusUser.id })}
      />

      {/* Create Group Modal */}
      <CreateGroupModal
        open={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        onCreated={handleGroupCreated}
        onToast={pushToast}
      />

      {/* Incoming / Active Voice & Video Call Overlay */}
      <CallOverlay
        callState={callState}
        audioBlocked={audioBlocked}
        micWarning={micWarning}
        onEnableAudio={enableRemoteAudio}
        remoteVideoRef={remoteVideoRef}
        localVideoRef={localVideoRef}
        onAccept={acceptCall}
        onReject={rejectCall}
        onEnd={endCall}
        onToggleMute={toggleMute}
        onToggleCamera={toggleCamera}
        onToggleMinimize={toggleMinimize}
      />

      {/* Clear Chat History Confirmation Modal */}
      {confirmClearChat && activeConversation && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => !clearingChat && setConfirmClearChat(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-cx-panel border border-cx-border shadow-glass p-6 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mb-3.5">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold">Clear chat history?</h3>
            <p className="text-xs text-cx-muted mt-1.5 leading-relaxed">
              This will permanently delete all messages and media in{" "}
              <strong className="text-cx-ink">
                {activeConversation.is_group
                  ? activeConversation.name
                  : activeConversation.other_user?.name || "this chat"}
              </strong>
              . This action cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={clearingChat}
                onClick={() => setConfirmClearChat(false)}
                className="px-4 py-2 rounded-xl bg-cx-elevated hover:bg-cx-hover text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearingChat}
                onClick={handleConfirmClearChat}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold transition disabled:opacity-60"
              >
                {clearingChat ? "Clearing..." : "Clear History"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Chat Confirmation Modal */}
      {deleteTargetConv && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => !deletingChat && setDeleteTargetConv(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-cx-panel border border-cx-border shadow-glass p-6 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mb-3.5">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold">
              {deleteTargetConv.is_group ? "Delete group?" : "Delete chat?"}
            </h3>
            <p className="text-xs text-cx-muted mt-1.5 leading-relaxed">
              This will permanently remove{" "}
              <strong className="text-cx-ink">
                {deleteTargetConv.is_group
                  ? deleteTargetConv.name
                  : deleteTargetConv.other_user?.name || "this chat"}
              </strong>{" "}
              and all its messages from the chat list. This cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingChat}
                onClick={() => setDeleteTargetConv(null)}
                className="px-4 py-2 rounded-xl bg-cx-elevated hover:bg-cx-hover text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingChat}
                onClick={handleConfirmDeleteChat}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold transition disabled:opacity-60"
              >
                {deletingChat
                  ? "Deleting..."
                  : deleteTargetConv.is_group
                  ? "Delete Group"
                  : "Delete Chat"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      <MediaLightbox media={lightboxMedia} onClose={() => setLightboxMedia(null)} />

      {/* Toast notifications */}
      <div className="fixed top-3 inset-x-3 sm:left-auto sm:right-4 sm:inset-x-auto z-[60] flex flex-col gap-2 sm:max-w-xs w-auto sm:w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-glass border backdrop-blur-md flex items-center justify-between gap-2 animate-slide-up ${
              t.type === "error"
                ? "bg-rose-500/95 text-white border-rose-400/40"
                : t.type === "success"
                ? "bg-cx-emerald/95 text-white border-emerald-400/40"
                : "bg-cx-panel/95 text-cx-ink border-cx-border"
            }`}
          >
            <span className="truncate">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="opacity-70 hover:opacity-100 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
