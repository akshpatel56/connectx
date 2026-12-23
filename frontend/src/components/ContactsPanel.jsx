import React, { useCallback, useEffect, useState } from "react";
import {
  MessageCircle,
  PhoneCall,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Video,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import { api } from "../lib/api";

export default function ContactsPanel({ onStartChat, onCallUser, onToast }) {
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(false);

  const [newPhone, setNewPhone] = useState("");
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  const loadContacts = useCallback(
    async (searchText = "") => {
      setLoading(true);
      try {
        const res = await api.getContacts(searchText);
        setContacts(res);
      } catch (err) {
        onToast?.(err.message, "error");
      } finally {
        setLoading(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadContacts(query);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, loadContacts]);

  const handleSaveContact = async (e) => {
    e.preventDefault();
    if (!newPhone.trim()) return;
    setSaving(true);
    try {
      const saved = await api.saveContact(newPhone.trim(), newName.trim());
      setNewPhone("");
      setNewName("");
      onToast?.(`Saved ${saved.display_name || saved.user?.name}!`, "success");
      loadContacts(query);
    } catch (err) {
      onToast?.(
        err.message || "This mobile number is not registered on ConnectX yet.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (entry) => {
    try {
      await api.removeContact(entry.user.id);
      setContacts((prev) => prev.filter((c) => c.user.id !== entry.user.id));
      onToast?.(`Removed ${entry.display_name} from contacts`, "info");
    } catch (err) {
      onToast?.(err.message || "Could not remove contact.", "error");
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-3">
        <h2 className="text-xl font-bold tracking-tight">My Contacts</h2>
        <p className="text-[11px] text-cx-muted">
          Only mobile numbers you save are shown here
        </p>
      </div>

      {/* Save new contact by exact phone number */}
      <form
        onSubmit={handleSaveContact}
        className="mx-4 mb-3 p-3 rounded-2xl bg-cx-elevated border border-cx-border space-y-2"
      >
        <label className="text-[11px] font-semibold text-cx-emerald uppercase tracking-wider flex items-center gap-1.5">
          <UserPlus className="w-3.5 h-3.5" />
          Save New Contact
        </label>
        <input
          type="tel"
          value={newPhone}
          onChange={(e) => setNewPhone(e.target.value)}
          placeholder="Enter full mobile number"
          required
          className="w-full rounded-xl bg-cx-panel border border-cx-border px-3 py-2 text-xs tabular-nums outline-none focus:border-cx-emerald transition"
        />
        <div className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Name (optional)"
            className="flex-1 min-w-0 rounded-xl bg-cx-panel border border-cx-border px-3 py-2 text-xs outline-none focus:border-cx-emerald transition"
          />
          <button
            type="submit"
            disabled={saving || !newPhone.trim()}
            className="px-3.5 py-2 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold transition shrink-0 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>

      {/* Filter saved contacts */}
      <div className="px-4 pb-2">
        <div className="relative">
          <Search className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved contacts..."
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

      {/* Saved contacts list */}
      <div className="flex-1 overflow-y-auto cx-scroll px-2 pb-4">
        <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-subtle flex items-center justify-between">
          <span>Saved Contacts</span>
          <span className="tabular-nums">{contacts.length}</span>
        </div>

        {loading ? (
          <div className="px-4 py-8 text-center text-xs text-cx-muted">
            Loading contacts...
          </div>
        ) : contacts.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-cx-elevated flex items-center justify-center text-cx-muted mb-2.5">
              <UserX className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold">
              {query ? "No matching saved contact" : "No saved contacts yet"}
            </p>
            <p className="text-xs text-cx-muted mt-1 leading-relaxed">
              {query
                ? "Try a different name or save their full mobile number above."
                : "Other users' numbers stay private. Enter a friend's full mobile number above to save them on ConnectX."}
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {contacts.map((entry) => {
              const u = entry.user;
              const displayName = entry.display_name || u?.name;
              return (
                <div
                  key={entry.id}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-cx-hover transition group"
                >
                  <Avatar user={{ ...u, name: displayName }} size="md" showStatus />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate flex items-center gap-1.5">
                      {displayName}
                      {u?.is_online && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#25D366] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11.5px] text-cx-muted tabular-nums truncate">
                      {u?.phone}
                    </div>
                    {u?.about && (
                      <div className="text-[11px] text-cx-subtle truncate">
                        {u.about}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCallUser({ ...u, name: displayName }, "video")}
                      title={`Video call ${displayName}`}
                      className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-emerald flex items-center justify-center transition"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onCallUser({ ...u, name: displayName }, "audio")}
                      title={`Voice call ${displayName}`}
                      className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-emerald flex items-center justify-center transition"
                    >
                      <PhoneCall className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartChat({ user_id: u.id })}
                      title={`Chat with ${displayName}`}
                      className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-ink flex items-center justify-center transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(entry)}
                      title={`Remove ${displayName}`}
                      className="w-7 h-8 rounded-xl hover:bg-rose-500/15 text-cx-subtle hover:text-rose-400 flex items-center justify-center transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 mx-3 p-3 rounded-2xl bg-cx-emerald/10 border border-cx-emerald/20 text-[11.5px] text-cx-muted flex gap-2">
          <UserCheck className="w-4 h-4 text-cx-emerald shrink-0 mt-0.5" />
          <span>
            <strong className="text-cx-ink">Privacy Protected:</strong> Nobody can
            browse all ConnectX numbers. Users only see contacts they explicitly save.
          </span>
        </div>
      </div>
    </div>
  );
}
