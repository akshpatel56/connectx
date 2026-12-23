import React, { useState } from "react";
import {
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Trash2,
  Video,
} from "lucide-react";
import Avatar from "./Avatar";
import { formatDuration, formatListTime } from "../lib/format";

export default function CallsPanel({
  calls,
  currentUserId,
  onCallUser,
  onDeleteCall,
  onClearCalls,
}) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-3 border-b border-cx-border flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Calls</h2>
          <p className="text-[11px] text-cx-muted">WebRTC voice &amp; video call history</p>
        </div>

        {calls.length > 0 && onClearCalls && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            title="Clear all call history"
            className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      {/* Inline confirm bar when clearing all calls */}
      {confirmClear && (
        <div className="mx-3 mt-2.5 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between gap-2 animate-fade-in">
          <span className="text-xs font-medium text-cx-ink">
            Clear all {calls.length} call logs?
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-2.5 py-1 rounded-lg bg-cx-panel border border-cx-border text-[11px] font-semibold hover:bg-cx-hover transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmClear(false);
                onClearCalls();
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-semibold transition"
            >
              Clear All
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto cx-scroll px-2 py-2">
        {calls.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-cx-elevated flex items-center justify-center text-cx-muted mb-3">
              <PhoneCall className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold">No calls yet</p>
            <p className="text-xs text-cx-muted mt-1">
              Open any chat and tap the phone or video icon to place a free WebRTC call.
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {calls.map((call) => {
              const isOutgoing = call.caller?.id === currentUserId;
              const peer = isOutgoing ? call.receiver : call.caller;
              const isVideo = call.call_type === "video";
              const isMissed =
                call.status === "missed" ||
                call.status === "rejected" ||
                call.status === "busy";

              return (
                <div
                  key={call.id}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-cx-hover transition group"
                >
                  <Avatar user={peer} size="md" showStatus />
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-sm font-semibold truncate flex items-center gap-1.5 ${
                        isMissed && !isOutgoing ? "text-rose-400" : "text-cx-ink"
                      }`}
                    >
                      {peer?.name || "Unknown"}
                      {isVideo && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cx-emerald/15 text-cx-emerald">
                          Video
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11.5px] text-cx-muted mt-0.5">
                      {isMissed ? (
                        <PhoneMissed className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : isOutgoing ? (
                        <PhoneOutgoing className="w-3.5 h-3.5 text-cx-emerald shrink-0" />
                      ) : (
                        <PhoneIncoming className="w-3.5 h-3.5 text-cx-emerald shrink-0" />
                      )}
                      <span className="capitalize">
                        {call.status === "ended"
                          ? `${isOutgoing ? "Outgoing" : "Incoming"} • ${formatDuration(call.duration_seconds)}`
                          : call.status === "accepted"
                          ? "Active"
                          : `${call.status} • ${isOutgoing ? "Outgoing" : "Incoming"}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[11px] text-cx-subtle tabular-nums">
                      {formatListTime(call.started_at)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => peer && onCallUser(peer, isVideo ? "video" : "audio")}
                        title={`${isVideo ? "Video" : "Voice"} call ${peer?.name}`}
                        className="w-8 h-8 rounded-xl bg-cx-elevated hover:bg-cx-emerald hover:text-white text-cx-emerald flex items-center justify-center transition"
                      >
                        {isVideo ? <Video className="w-4 h-4" /> : <PhoneCall className="w-4 h-4" />}
                      </button>
                      {onDeleteCall && (
                        <button
                          type="button"
                          onClick={() => onDeleteCall(call.id)}
                          title="Delete call log"
                          className="w-8 h-8 rounded-xl hover:bg-rose-500/15 text-cx-subtle hover:text-rose-400 flex items-center justify-center transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
