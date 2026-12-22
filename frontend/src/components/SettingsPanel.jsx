import React from "react";
import {
  Ban,
  Bell,
  LogOut,
  Moon,
  Radio,
  Shield,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import Avatar from "./Avatar";

export default function SettingsPanel({
  theme,
  onToggleTheme,
  soundEnabled,
  onToggleSound,
  blockedUsers,
  onUnblock,
  onLogout,
  onEnableNotifications,
  notifPermission,
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-3 border-b border-cx-border">
        <h2 className="text-xl font-bold tracking-tight">Settings</h2>
        <p className="text-[11px] text-cx-muted">Privacy, alerts &amp; appearance</p>
      </div>

      <div className="flex-1 overflow-y-auto cx-scroll p-4 space-y-5">
        {/* Preferences */}
        <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-cx-hover transition text-left"
          >
            <div className="flex items-center gap-3">
              {theme === "dark" ? (
                <Moon className="w-4 h-4 text-cx-emerald" />
              ) : (
                <Sun className="w-4 h-4 text-cx-emerald" />
              )}
              <div>
                <div className="text-sm font-semibold">Appearance</div>
                <div className="text-[11px] text-cx-muted">
                  {theme === "dark" ? "Obsidian Dark theme" : "Crisp Light theme"}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-cx-panel border border-cx-border">
              Toggle
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-cx-hover transition text-left"
          >
            <div className="flex items-center gap-3">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-cx-emerald" />
              ) : (
                <VolumeX className="w-4 h-4 text-cx-subtle" />
              )}
              <div>
                <div className="text-sm font-semibold">Sounds &amp; Ringtone</div>
                <div className="text-[11px] text-cx-muted">
                  Message chimes and call ringing
                </div>
              </div>
            </div>
            <span
              className={`w-10 h-5 rounded-full p-0.5 transition flex items-center ${
                soundEnabled ? "bg-cx-emerald justify-end" : "bg-cx-subtle/40 justify-start"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
            </span>
          </button>

          <button
            type="button"
            onClick={onEnableNotifications}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-cx-hover transition text-left"
          >
            <div className="flex items-center gap-3">
              <Bell className="w-4 h-4 text-cx-emerald" />
              <div>
                <div className="text-sm font-semibold">Desktop Alerts</div>
                <div className="text-[11px] text-cx-muted capitalize">
                  Status: {notifPermission}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-cx-emerald">
              {notifPermission === "granted" ? "Active" : "Enable"}
            </span>
          </button>
        </div>

        {/* Blocked Users */}
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-muted mb-2 px-1">
            <Ban className="w-3.5 h-3.5 text-rose-400" />
            Blocked Users ({blockedUsers.length})
          </div>

          {blockedUsers.length === 0 ? (
            <div className="rounded-2xl bg-cx-elevated border border-cx-border p-4 text-center text-xs text-cx-muted">
              No blocked users. You can block anyone from their chat menu.
            </div>
          ) : (
            <div className="rounded-2xl bg-cx-elevated border border-cx-border divide-y divide-cx-border overflow-hidden">
              {blockedUsers.map((entry) => (
                <div
                  key={entry.id}
                  className="px-3.5 py-2.5 flex items-center gap-3"
                >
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

        {/* WebRTC / Telephony note */}
        <div className="rounded-2xl bg-cx-emerald/10 border border-cx-emerald/20 p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-cx-ink">
            <Radio className="w-3.5 h-3.5 text-cx-emerald" />
            About ConnectX Voice Calling
          </div>
          <p className="text-cx-muted leading-relaxed">
            Internet voice calls connect registered ConnectX users directly via
            WebRTC peer-to-peer audio. Calling ordinary mobile numbers outside
            ConnectX requires an external telephony provider.
          </p>
        </div>

        <div className="rounded-2xl bg-cx-elevated border border-cx-border p-3.5 text-xs text-cx-muted flex items-start gap-2">
          <Shield className="w-4 h-4 text-cx-emerald shrink-0 mt-0.5" />
          <span>
            Blocked users cannot send you messages or trigger incoming voice
            calls until unblocked.
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="w-full py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-sm font-semibold flex items-center justify-center gap-2 transition"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );
}
