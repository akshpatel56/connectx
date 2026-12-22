import React, { useState } from "react";
import { Camera, Check, LogOut, Phone, ShieldCheck } from "lucide-react";
import Avatar from "./Avatar";
import { api } from "../lib/api";

export default function ProfilePanel({ user, onUserUpdated, onLogout, onToast }) {
  const [name, setName] = useState(user?.name || "");
  const [about, setAbout] = useState(user?.about || "");
  const [saving, setSaving] = useState(false);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("profile_image", file);
      const updated = await api.updateProfile(fd);
      onUserUpdated(updated);
      onToast?.("Profile photo updated!", "success");
    } catch (err) {
      onToast?.(err.message || "Could not upload photo.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast?.("Name cannot be empty.", "error");
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("about", about.trim());
      const updated = await api.updateProfile(fd);
      onUserUpdated(updated);
      onToast?.("Profile saved!", "success");
    } catch (err) {
      onToast?.(err.message || "Could not save profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-3 border-b border-cx-border">
        <h2 className="text-xl font-bold tracking-tight">Profile</h2>
        <p className="text-[11px] text-cx-muted">Manage your ConnectX identity</p>
      </div>

      <div className="flex-1 overflow-y-auto cx-scroll p-5 space-y-6">
        {/* Avatar picker */}
        <div className="flex flex-col items-center">
          <label className="relative cursor-pointer group">
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <Avatar user={user} size="xl" showStatus />
            <div className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center text-white">
              <Camera className="w-6 h-6" />
              <span className="text-[10px] font-semibold mt-1">Change Photo</span>
            </div>
          </label>
          <h3 className="mt-3 text-base font-bold">{user?.name}</h3>
          <p className="text-xs text-cx-muted tabular-nums flex items-center gap-1 mt-0.5">
            <Phone className="w-3 h-3 text-cx-emerald" />
            {user?.phone}
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-cx-emerald block mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl bg-cx-elevated border border-cx-border px-3.5 py-2.5 text-sm outline-none focus:border-cx-emerald transition"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-cx-emerald block mb-1.5">
              About
            </label>
            <textarea
              rows={3}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              maxLength={220}
              className="w-full rounded-xl bg-cx-elevated border border-cx-border px-3.5 py-2.5 text-sm outline-none focus:border-cx-emerald transition resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>

        <div className="rounded-2xl bg-cx-elevated border border-cx-border p-3.5 text-xs text-cx-muted flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-cx-emerald shrink-0 mt-0.5" />
          <div>
            Your account is authenticated with <strong className="text-cx-ink">JWT</strong>{" "}
            and connected over an encrypted WebSocket signaling channel.
          </div>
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
