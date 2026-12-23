import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Bell,
  ChevronRight,
  Database,
  Eye,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  Palette,
  Radio,
  Shield,
  Star,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import Avatar from "./Avatar";
import { api } from "../lib/api";
import { formatDuration, formatListTime } from "../lib/format";

const WALLPAPERS = [
  { id: "default", label: "Default", swatch: "bg-cx-chat" },
  { id: "emerald", label: "Emerald", swatch: "bg-[#06211c]" },
  { id: "midnight", label: "Midnight", swatch: "bg-[#0b132b]" },
  { id: "sand", label: "Sand", swatch: "bg-[#efe4d2]" },
  { id: "solid", label: "Clean", swatch: "bg-slate-600/40" },
];

const FONT_SIZES = [
  { id: "sm", label: "Small" },
  { id: "md", label: "Medium" },
  { id: "lg", label: "Large" },
];

function ToggleRow({ icon: Icon, iconClass = "text-cx-emerald", title, subtitle, value, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-cx-hover transition text-left"
    >
      <div className="flex items-center gap-3 min-w-0">
        <Icon className={`w-[18px] h-[18px] shrink-0 ${iconClass}`} />
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">{title}</div>
          {subtitle && <div className="text-[11px] text-cx-muted truncate">{subtitle}</div>}
        </div>
      </div>
      <span
        className={`w-10 h-5 rounded-full p-0.5 transition flex items-center shrink-0 ${
          value ? "bg-cx-emerald justify-end" : "bg-cx-subtle/40 justify-start"
        }`}
      >
        <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
      </span>
    </button>
  );
}

export default function SettingsPanel({
  user,
  theme,
  onToggleTheme,
  soundEnabled,
  onToggleSound,
  blockedUsers,
  onUnblock,
  onLogout,
  onEnableNotifications,
  notifPermission,
  onOpenProfile,
  chatPrefs,
  onUpdateChatPrefs,
  conversationsCount,
  callsCount,
  onClearCalls,
  onJumpToChat,
  onToast,
}) {
  const [section, setSection] = useState("main");
  // main | account | privacy | chats | starred | notifications | storage | help

  // Change password state
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  // Delete account state
  const [showDeleteAcc, setShowDeleteAcc] = useState(false);
  const [deletePass, setDeletePass] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Starred messages state
  const [starred, setStarred] = useState([]);
  const [starredLoading, setStarredLoading] = useState(false);

  useEffect(() => {
    if (section !== "starred") return;
    setStarredLoading(true);
    api
      .getStarredMessages()
      .then((res) => setStarred(res))
      .catch(() => {})
      .finally(() => setStarredLoading(false));
  }, [section]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPass.length < 6) {
      onToast?.("New password must be at least 6 characters.", "error");
      return;
    }
    setPwBusy(true);
    try {
      await api.changePassword(oldPass, newPass);
      setOldPass("");
      setNewPass("");
      onToast?.("Password changed successfully!", "success");
    } catch (err) {
      onToast?.(err.message || "Could not change password.", "error");
    } finally {
      setPwBusy(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!deletePass) return;
    setDeleteBusy(true);
    try {
      await api.deleteAccount(deletePass);
      onToast?.("Account deleted", "info");
      onLogout();
    } catch (err) {
      onToast?.(err.message || "Could not delete account.", "error");
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleUnstar = async (msgId) => {
    try {
      await api.toggleStarMessage(msgId);
      setStarred((prev) => prev.filter((m) => m.id !== msgId));
      onToast?.("Star removed", "info");
    } catch {
      // ignore
    }
  };

  const titles = {
    main: "Settings",
    account: "Account",
    privacy: "Privacy",
    chats: "Chats",
    starred: "Starred Messages",
    notifications: "Notifications",
    storage: "Storage & Data",
    help: "Help & Info",
  };

  const menuItems = [
    {
      id: "account",
      icon: KeyRound,
      label: "Account",
      sub: "Change password, security, delete account",
      color: "text-sky-400 bg-sky-500/15",
    },
    {
      id: "privacy",
      icon: Lock,
      label: "Privacy",
      sub: `Blocked contacts (${blockedUsers.length}), read receipts`,
      color: "text-emerald-400 bg-emerald-500/15",
    },
    {
      id: "chats",
      icon: MessageSquare,
      label: "Chats",
      sub: "Theme, wallpaper, font size, enter key",
      color: "text-teal-400 bg-teal-500/15",
    },
    {
      id: "starred",
      icon: Star,
      label: "Starred Messages",
      sub: "View your saved & starred messages",
      color: "text-amber-400 bg-amber-500/15",
    },
    {
      id: "notifications",
      icon: Bell,
      label: "Notifications",
      sub: "Message chimes, call ringtones, alerts",
      color: "text-violet-400 bg-violet-500/15",
    },
    {
      id: "storage",
      icon: Database,
      label: "Storage & Data",
      sub: `${conversationsCount} chats • ${callsCount} calls`,
      color: "text-cyan-400 bg-cyan-500/15",
    },
    {
      id: "help",
      icon: HelpCircle,
      label: "Help & App Info",
      sub: "About ConnectX, WebRTC calling info",
      color: "text-rose-400 bg-rose-500/15",
    },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-cx-border flex items-center gap-2.5">
        {section !== "main" && (
          <button
            type="button"
            onClick={() => {
              setSection("main");
              setShowDeleteAcc(false);
            }}
            className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-ink shrink-0"
            aria-label="Back to settings"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div>
          <h2 className="text-xl font-bold tracking-tight leading-tight">
            {titles[section]}
          </h2>
          {section === "main" && (
            <p className="text-[11px] text-cx-muted">Account, privacy, chats &amp; alerts</p>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto cx-scroll p-4 space-y-4">
        {/* MAIN MENU */}
        {section === "main" && (
          <>
            {/* Profile card */}
            <button
              type="button"
              onClick={onOpenProfile}
              className="w-full p-3 rounded-2xl bg-cx-elevated hover:bg-cx-hover border border-cx-border flex items-center gap-3 text-left transition"
            >
              <Avatar user={user} size="lg" showStatus />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold truncate">{user?.name}</div>
                <div className="text-[11.5px] text-cx-muted truncate">
                  {user?.about || "Hey there! I am using ConnectX."}
                </div>
                <div className="text-[10.5px] text-cx-emerald tabular-nums mt-0.5">
                  {user?.phone}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-cx-subtle shrink-0" />
            </button>

            <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
              {menuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className="w-full px-3.5 py-3 flex items-center gap-3 hover:bg-cx-hover transition text-left"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold">{item.label}</div>
                      <div className="text-[11px] text-cx-muted truncate">{item.sub}</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-cx-subtle shrink-0" />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-sm font-semibold flex items-center justify-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </>
        )}

        {/* ACCOUNT */}
        {section === "account" && (
          <>
            <form
              onSubmit={handleChangePassword}
              className="rounded-2xl bg-cx-elevated border border-cx-border p-4 space-y-3"
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-cx-emerald" />
                Change Password
              </div>
              <input
                type="password"
                value={oldPass}
                onChange={(e) => setOldPass(e.target.value)}
                placeholder="Current password"
                required
                className="w-full rounded-xl bg-cx-panel border border-cx-border px-3 py-2 text-xs outline-none focus:border-cx-emerald"
              />
              <input
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="New password (min 6 chars)"
                required
                className="w-full rounded-xl bg-cx-panel border border-cx-border px-3 py-2 text-xs outline-none focus:border-cx-emerald"
              />
              <button
                type="submit"
                disabled={pwBusy}
                className="w-full py-2 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold transition disabled:opacity-60"
              >
                {pwBusy ? "Updating..." : "Update Password"}
              </button>
            </form>

            <div className="rounded-2xl bg-cx-elevated border border-cx-border p-4 space-y-1.5 text-xs text-cx-muted">
              <div className="font-semibold text-cx-ink flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-cx-emerald" />
                Security
              </div>
              <p>
                Your session is protected with JWT authentication. API and WebSocket
                signaling travel over HTTPS / WSS in production.
              </p>
            </div>

            {!showDeleteAcc ? (
              <button
                type="button"
                onClick={() => setShowDeleteAcc(true)}
                className="w-full py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <Trash2 className="w-4 h-4" />
                Delete My Account
              </button>
            ) : (
              <form
                onSubmit={handleDeleteAccount}
                className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 space-y-3"
              >
                <div className="text-xs font-bold text-rose-400">
                  Permanently delete your ConnectX account?
                </div>
                <p className="text-[11px] text-cx-muted">
                  Enter your password to confirm. This deletes your profile and cannot be undone.
                </p>
                <input
                  type="password"
                  value={deletePass}
                  onChange={(e) => setDeletePass(e.target.value)}
                  placeholder="Enter password to confirm"
                  required
                  className="w-full rounded-xl bg-cx-panel border border-rose-500/30 px-3 py-2 text-xs outline-none focus:border-rose-400"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteAcc(false);
                      setDeletePass("");
                    }}
                    className="flex-1 py-2 rounded-xl bg-cx-panel border border-cx-border text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleteBusy}
                    className="flex-1 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {deleteBusy ? "Deleting..." : "Delete Forever"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {/* PRIVACY */}
        {section === "privacy" && (
          <>
            <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
              <ToggleRow
                icon={Eye}
                title="Read Receipts"
                subtitle="Show blue double-ticks on chats"
                value={chatPrefs.readReceipts}
                onToggle={() =>
                  onUpdateChatPrefs({ readReceipts: !chatPrefs.readReceipts })
                }
              />
              <ToggleRow
                icon={Shield}
                title="Private Saved Contacts"
                subtitle="Only saved numbers can see you"
                value={true}
                onToggle={() =>
                  onToast?.("Private Contacts lock is always enabled for your safety.", "info")
                }
              />
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-muted mb-2 px-1">
                <Ban className="w-3.5 h-3.5 text-rose-400" />
                Blocked Contacts ({blockedUsers.length})
              </div>
              {blockedUsers.length === 0 ? (
                <div className="rounded-2xl bg-cx-elevated border border-cx-border p-4 text-center text-xs text-cx-muted">
                  No blocked contacts.
                </div>
              ) : (
                <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
                  {blockedUsers.map((entry) => (
                    <div key={entry.id} className="px-3.5 py-2.5 flex items-center gap-3">
                      <Avatar user={entry.blocked} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {entry.blocked?.name}
                        </div>
                        <div className="text-[11px] text-cx-muted tabular-nums">
                          {entry.blocked?.phone}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUnblock(entry.blocked.id)}
                        className="px-3 py-1.5 rounded-xl bg-cx-panel hover:bg-cx-emerald hover:text-white text-xs font-semibold border border-cx-border transition"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* CHATS */}
        {section === "chats" && (
          <>
            <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full px-4 py-3 flex items-center justify-between hover:bg-cx-hover transition text-left"
              >
                <div className="flex items-center gap-3">
                  {theme === "dark" ? (
                    <Moon className="w-[18px] h-[18px] text-cx-emerald" />
                  ) : (
                    <Sun className="w-[18px] h-[18px] text-cx-emerald" />
                  )}
                  <div>
                    <div className="text-sm font-semibold">Theme</div>
                    <div className="text-[11px] text-cx-muted">
                      {theme === "dark" ? "Obsidian Dark" : "Crisp Light"}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-cx-panel border border-cx-border">
                  Switch
                </span>
              </button>

              <ToggleRow
                icon={MessageSquare}
                title="Enter is Send"
                subtitle="Press Enter key to send messages"
                value={chatPrefs.enterToSend}
                onToggle={() =>
                  onUpdateChatPrefs({ enterToSend: !chatPrefs.enterToSend })
                }
              />
            </div>

            {/* Wallpaper selector */}
            <div className="rounded-2xl bg-cx-elevated border border-cx-border p-4 space-y-2.5">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-cx-emerald" />
                Chat Wallpaper
              </div>
              <div className="grid grid-cols-5 gap-2">
                {WALLPAPERS.map((wp) => {
                  const active = chatPrefs.wallpaper === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onUpdateChatPrefs({ wallpaper: wp.id })}
                      className="flex flex-col items-center gap-1"
                    >
                      <span
                        className={`w-full aspect-square rounded-xl border-2 transition ${wp.swatch} ${
                          active ? "border-cx-emerald scale-105" : "border-cx-border"
                        }`}
                      />
                      <span className="text-[10px] text-cx-muted font-medium">
                        {wp.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font size selector */}
            <div className="rounded-2xl bg-cx-elevated border border-cx-border p-4 space-y-2.5">
              <div className="text-xs font-bold">Chat Font Size</div>
              <div className="grid grid-cols-3 gap-2">
                {FONT_SIZES.map((fs) => {
                  const active = chatPrefs.fontSize === fs.id;
                  return (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => onUpdateChatPrefs({ fontSize: fs.id })}
                      className={`py-2 rounded-xl text-xs font-semibold border transition ${
                        active
                          ? "bg-cx-emerald/15 border-cx-emerald text-cx-emerald"
                          : "bg-cx-panel border-cx-border text-cx-muted hover:text-cx-ink"
                      }`}
                    >
                      {fs.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* STARRED MESSAGES */}
        {section === "starred" && (
          <div className="space-y-2">
            {starredLoading ? (
              <div className="text-center py-10 text-xs text-cx-muted">
                Loading starred messages...
              </div>
            ) : starred.length === 0 ? (
              <div className="rounded-2xl bg-cx-elevated border border-cx-border p-6 text-center">
                <Star className="w-8 h-8 mx-auto text-amber-400/70 mb-2" />
                <div className="text-sm font-semibold">No starred messages</div>
                <p className="text-xs text-cx-muted mt-1">
                  Tap any message inside a chat and choose <strong>Star</strong> to bookmark it here.
                </p>
              </div>
            ) : (
              starred.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl bg-cx-elevated border border-cx-border p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-cx-emerald truncate">
                      {m.sender?.name || "Unknown"}
                    </span>
                    <span className="text-[10.5px] text-cx-subtle tabular-nums">
                      {formatListTime(m.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-cx-ink line-clamp-3 break-words">
                    {m.media_type === "audio"
                      ? `Voice note (${formatDuration(m.media_duration)})`
                      : m.media_type === "image"
                      ? m.content || "Photo"
                      : m.media_type === "video"
                      ? m.content || "Video"
                      : m.media_type === "file"
                      ? m.media_name || "Document"
                      : m.content}
                  </p>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onJumpToChat?.(m.conversation)}
                      className="text-[11px] font-semibold text-cx-emerald hover:underline"
                    >
                      Open chat
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUnstar(m.id)}
                      className="text-[11px] font-semibold text-rose-400 hover:underline"
                    >
                      Unstar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* NOTIFICATIONS */}
        {section === "notifications" && (
          <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
            <ToggleRow
              icon={soundEnabled ? Volume2 : VolumeX}
              iconClass={soundEnabled ? "text-cx-emerald" : "text-cx-subtle"}
              title="Sounds & Ringtone"
              subtitle="Play message chime and call ringing"
              value={soundEnabled}
              onToggle={onToggleSound}
            />
            <button
              type="button"
              onClick={onEnableNotifications}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-cx-hover transition text-left"
            >
              <div className="flex items-center gap-3">
                <Bell className="w-[18px] h-[18px] text-cx-emerald" />
                <div>
                  <div className="text-sm font-semibold">Desktop / Browser Alerts</div>
                  <div className="text-[11px] text-cx-muted capitalize">
                    Status: {notifPermission}
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-cx-emerald">
                {notifPermission === "granted" ? "Active" : "Enable"}
              </span>
            </button>
          </div>
        )}

        {/* STORAGE & DATA */}
        {section === "storage" && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-cx-elevated border border-cx-border p-3 text-center">
                <div className="text-lg font-bold tabular-nums text-cx-emerald">
                  {conversationsCount}
                </div>
                <div className="text-[10.5px] text-cx-muted">Chats</div>
              </div>
              <div className="rounded-2xl bg-cx-elevated border border-cx-border p-3 text-center">
                <div className="text-lg font-bold tabular-nums text-sky-400">
                  {callsCount}
                </div>
                <div className="text-[10.5px] text-cx-muted">Calls</div>
              </div>
              <div className="rounded-2xl bg-cx-elevated border border-cx-border p-3 text-center">
                <div className="text-lg font-bold tabular-nums text-rose-400">
                  {blockedUsers.length}
                </div>
                <div className="text-[10.5px] text-cx-muted">Blocked</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onClearCalls?.()}
              className="w-full py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 transition"
            >
              <Trash2 className="w-4 h-4" />
              Clear All Call History
            </button>
          </>
        )}

        {/* HELP & INFO */}
        {section === "help" && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-cx-emerald/10 border border-cx-emerald/20 p-4 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-cx-ink">
                <Radio className="w-4 h-4 text-cx-emerald" />
                About ConnectX Voice &amp; Video Calling
              </div>
              <p className="text-cx-muted leading-relaxed">
                ConnectX voice and video calls connect registered ConnectX users directly via
                peer-to-peer WebRTC (with STUN + TURN relay support). Calling ordinary mobile
                numbers outside ConnectX requires a separate telephony gateway.
              </p>
            </div>

            <div className="rounded-2xl bg-cx-elevated border border-cx-border p-4 text-xs text-cx-muted space-y-1">
              <div className="font-bold text-cx-ink">ConnectX Web v2.0</div>
              <div>Frontend: React + Vite + Tailwind CSS</div>
              <div>Backend: Django + DRF + Channels + Daphne</div>
              <div>Database: Neon PostgreSQL (Permanent)</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
