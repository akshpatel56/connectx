import React from "react";
import { Plus, Sparkles } from "lucide-react";
import Avatar from "./Avatar";
import { formatListTime } from "../lib/format";

export default function StatusPanel({
  user,
  myStatuses,
  contactStatuses,
  onOpenCreate,
  onViewGroup,
}) {
  const recent = contactStatuses.filter((g) => g.has_unseen);
  const viewed = contactStatuses.filter((g) => !g.has_unseen);
  const latestMine = myStatuses[myStatuses.length - 1];

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-3 border-b border-cx-border flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Status</h2>
          <p className="text-[11px] text-cx-muted">24-hour updates from saved contacts</p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          title="Add status update"
          className="w-9 h-9 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white flex items-center justify-center shadow-sm transition"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto cx-scroll p-2 space-y-4">
        {/* My Status */}
        <div className="flex items-center gap-3 px-2.5 py-2.5 rounded-2xl hover:bg-cx-hover transition">
          <button
            type="button"
            onClick={() => {
              if (myStatuses.length > 0) {
                onViewGroup({ user, display_name: "My Status", statuses: myStatuses }, true);
              } else {
                onOpenCreate();
              }
            }}
            className="flex-1 flex items-center gap-3 text-left min-w-0"
          >
            <div className="relative shrink-0">
              <div
                className={`p-0.5 rounded-full ${
                  myStatuses.length > 0
                    ? "ring-2 ring-cx-emerald"
                    : "ring-1 ring-cx-border"
                }`}
              >
                <Avatar user={user} size="md" />
              </div>
              {myStatuses.length === 0 && (
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-cx-emerald text-white border-2 border-cx-panel flex items-center justify-center">
                  <Plus className="w-3 h-3" strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">My Status</div>
              <div className="text-[11.5px] text-cx-muted truncate">
                {myStatuses.length > 0
                  ? `${myStatuses.length} active • ${formatListTime(latestMine?.created_at)}`
                  : "Tap to add a status update"}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenCreate}
            title="Post new status"
            className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-emerald flex items-center justify-center transition shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Recent updates */}
        {recent.length > 0 && (
          <div>
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-emerald">
              Recent updates ({recent.length})
            </div>
            <div className="space-y-0.5">
              {recent.map((g) => (
                <button
                  key={g.user.id}
                  type="button"
                  onClick={() => onViewGroup(g, false)}
                  className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-2xl hover:bg-cx-hover transition text-left"
                >
                  <div className="p-0.5 rounded-full ring-2 ring-[#25D366] shrink-0">
                    <Avatar user={{ ...g.user, name: g.display_name }} size="md" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{g.display_name}</div>
                    <div className="text-[11.5px] text-cx-muted tabular-nums">
                      {g.statuses.length} update{g.statuses.length === 1 ? "" : "s"} &bull;{" "}
                      {formatListTime(g.latest_at)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Viewed updates */}
        {viewed.length > 0 && (
          <div>
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-cx-subtle">
              Viewed updates ({viewed.length})
            </div>
            <div className="space-y-0.5">
              {viewed.map((g) => (
                <button
                  key={g.user.id}
                  type="button"
                  onClick={() => onViewGroup(g, false)}
                  className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-2xl hover:bg-cx-hover transition text-left opacity-80"
                >
                  <div className="p-0.5 rounded-full ring-2 ring-cx-subtle/40 shrink-0">
                    <Avatar user={{ ...g.user, name: g.display_name }} size="md" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{g.display_name}</div>
                    <div className="text-[11.5px] text-cx-muted tabular-nums">
                      {formatListTime(g.latest_at)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {recent.length === 0 && viewed.length === 0 && (
          <div className="px-6 py-10 text-center">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-cx-elevated flex items-center justify-center text-cx-emerald mb-2.5">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold">No recent status updates</p>
            <p className="text-xs text-cx-muted mt-1 leading-relaxed">
              Status updates from your saved contacts appear here and disappear after 24 hours.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
