import React, { useEffect, useState } from "react";
import { Camera, Check, Search, Users, X } from "lucide-react";
import Avatar from "./Avatar";
import { api } from "../lib/api";

export default function CreateGroupModal({ open, onClose, onCreated, onToast }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [iconFile, setIconFile] = useState(null);
  const [iconPreview, setIconPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .getContacts(query)
      .then((res) => {
        if (!cancelled) {
          setUsers(
            res.map((entry) => ({
              ...entry.user,
              name: entry.display_name || entry.user?.name,
            }))
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, query]);

  useEffect(() => {
    if (!open) {
      setName("");
      setDescription("");
      setQuery("");
      setSelectedIds([]);
      if (iconPreview) URL.revokeObjectURL(iconPreview);
      setIconFile(null);
      setIconPreview(null);
    }
  }, [open]);

  if (!open) return null;

  const toggleUser = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleIconPick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIconFile(file);
    setIconPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast?.("Enter a group name.", "error");
      return;
    }
    if (selectedIds.length === 0) {
      onToast?.("Select at least one member.", "error");
      return;
    }
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      if (description.trim()) fd.append("description", description.trim());
      fd.append("member_ids", JSON.stringify(selectedIds));
      if (iconFile) fd.append("group_image", iconFile);
      const group = await api.createGroup(fd);
      onCreated(group);
      onClose();
      onToast?.(`Group "${group.name}" created!`, "success");
    } catch (err) {
      onToast?.(err.message || "Could not create group.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-cx-panel border border-cx-border shadow-glass overflow-hidden animate-slide-up flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-cx-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cx-emerald/15 text-cx-emerald flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">New Group Chat</h3>
              <p className="text-[11px] text-cx-muted">
                {selectedIds.length} member{selectedIds.length === 1 ? "" : "s"} selected
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="p-5 space-y-4 border-b border-cx-border">
            <div className="flex items-center gap-3.5">
              <label className="relative cursor-pointer shrink-0 group">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleIconPick}
                  className="hidden"
                />
                {iconPreview ? (
                  <img
                    src={iconPreview}
                    alt="Group icon"
                    className="w-14 h-14 rounded-full object-cover ring-2 ring-cx-emerald"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-cx-elevated border border-dashed border-cx-border flex flex-col items-center justify-center text-cx-muted group-hover:border-cx-emerald group-hover:text-cx-emerald transition">
                    <Camera className="w-5 h-5" />
                  </div>
                )}
              </label>

              <div className="flex-1 space-y-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter group name"
                  required
                  className="w-full rounded-xl bg-cx-elevated border border-cx-border px-3.5 py-2 text-sm outline-none focus:border-cx-emerald transition"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description (optional)"
                  className="w-full rounded-xl bg-cx-elevated border border-cx-border px-3.5 py-1.5 text-xs outline-none focus:border-cx-emerald transition"
                />
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search members by name or phone..."
                className="w-full rounded-xl bg-cx-elevated pl-9 pr-3 py-2 text-xs outline-none border border-transparent focus:border-cx-emerald/50"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto cx-scroll px-3 py-2 space-y-1 min-h-[160px]">
            {users.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-cx-muted">
                No saved contacts found. Save your friends&apos; numbers in the{" "}
                <strong className="text-cx-ink">Contacts</strong> tab first to add them to a group.
              </div>
            ) : (
              users.map((u) => {
                const picked = selectedIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleUser(u.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-left transition ${
                      picked ? "bg-cx-emerald/15" : "hover:bg-cx-hover"
                    }`}
                  >
                    <Avatar user={u} size="sm" showStatus />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{u.name}</div>
                      <div className="text-[11px] text-cx-muted tabular-nums">
                        {u.phone}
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

          <div className="p-4 border-t border-cx-border flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-cx-elevated hover:bg-cx-hover text-xs font-semibold transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim() || selectedIds.length === 0}
              className="px-5 py-2 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold transition disabled:opacity-50"
            >
              {loading ? "Creating..." : "Create Group"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
