import React, { useEffect, useState } from "react";
import {
  MessageCircle,
  Phone,
  PhoneCall,
  Search,
  UserCheck,
  UserX,
  Video,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import { api } from "../lib/api";

export default function ContactsPanel({ onStartChat, onCallUser, onToast }) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.searchUsers(query);
        if (!cancelled) setUsers(res);
      } catch (err) {
        if (!cancelled) onToast?.(err.message, "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, onToast]);

  const handleQuickLookup = async (e) => {
    e.preventDefault();
    if (!lookupPhone.trim()) return;
    setLookupBusy(true);
    try {
      const conv = await api.startConversation({ phone: lookupPhone.trim() });
      setLookupPhone("");
      onStartChat(conv);
    } catch (err) {
      onToast?.(
        err.message || "No registered ConnectX user found with that number.",
        "error"
      );
    } finally {
      setLookupBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-3">
        <h2 className="text-xl font-bold tracking-tight">Contacts</h2>
        <p className="text-[11px] text-cx-muted">
          Search registered ConnectX users by mobile number
        </p>
      </div>

      {/* Exact phone number quick-connect */}
      <form
        onSubmit={handleQuickLookup}
        className="mx-4 mb-3 p-3 rounded-2xl bg-cx-elevated border border-cx-border"
      >
        <label className="text-[11px] font-semibold text-cx-emerald uppercase tracking-wider flex items-center gap-1.5 mb-2">
          <Phone className="w-3 h-3" />
          Connect by Mobile Number
        </label>
        <div className="flex gap-2">
          <input
            type="tel"
            value={lookupPhone}
            onChange={(e) => setLookupPhone(e.target.value)}
            placeholder="Enter mobile number"
            className="flex-1 min-w-0 rounded-xl bg-cx-panel border border-cx-border px-3 py-2 text-xs tabular-nums outline-none focus:border-cx-emerald transition"
          />
          <button
            type="submit"
            disabled={lookupBusy}
            className="px-3 py-2 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold transition shrink-0 disabled:opacity-60"
          >
            {lookupBusy ? "..." : "Chat"}
          </button>
        </div>
      </form>

      {/* Filter directory */}
      <div className="px-4 pb-2">
        <div className="relative">
          <Search className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter registered users..."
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
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto cx-scroll px-2 pb-4">
        <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-subtle flex items-center justify-between">
          <span>Registered on ConnectX</span>
          <span className="tabular-nums">{users.length}</span>
        </div>

        {loading ? (
          <div className="px-4 py-8 text-center text-xs text-cx-muted">
            Searching directory...
          </div>
        ) : users.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-cx-elevated flex items-center justify-center text-cx-muted mb-2.5">
              <UserX className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold">No matching users</p>
            <p className="text-xs text-cx-muted mt-1">
              Ask your friend to register with their mobile number on ConnectX.
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-cx-hover transition group"
              >
                <Avatar user={u} size="md" showStatus />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate flex items-center gap-1.5">
                    {u.name}
                    {u.is_online && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#25D366]" />
                    )}
                  </div>
                  <div className="text-[11.5px] text-cx-muted tabular-nums truncate">
                    {u.phone}
                  </div>
                  {u.about && (
                    <div className="text-[11px] text-cx-subtle truncate">
                      {u.about}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onCallUser(u, "video")}
                    title={`Video call ${u.name}`}
                    className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-emerald flex items-center justify-center transition"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onCallUser(u, "audio")}
                    title={`Voice call ${u.name}`}
                    className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-emerald flex items-center justify-center transition"
                  >
                    <PhoneCall className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartChat({ user_id: u.id })}
                    title={`Chat with ${u.name}`}
                    className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-ink flex items-center justify-center transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 mx-3 p-3 rounded-2xl bg-cx-emerald/10 border border-cx-emerald/20 text-[11.5px] text-cx-muted flex gap-2">
          <UserCheck className="w-4 h-4 text-cx-emerald shrink-0 mt-0.5" />
          <span>
            ConnectX voice calls work directly between registered ConnectX users
            via <strong className="text-cx-ink">WebRTC</strong>. Regular mobile
            network numbers require a telephony gateway.
          </span>
        </div>
      </div>
    </div>
  );
}
