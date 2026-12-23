import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, MessageCircle, Trash2, X } from "lucide-react";
import Avatar from "./Avatar";
import { STATUS_GRADIENTS } from "./statusThemes";
import { formatListTime, formatTime } from "../lib/format";

export default function StatusViewerModal({
  group,
  isMine,
  onClose,
  onViewed,
  onDelete,
  onReply,
}) {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [showViewers, setShowViewers] = useState(false);

  const statuses = group?.statuses || [];
  const current = statuses[index];

  useEffect(() => {
    setIndex(0);
    setProgress(0);
    setShowViewers(false);
  }, [group?.user?.id]);

  // Mark status as viewed
  useEffect(() => {
    if (!current || isMine) return;
    onViewed?.(current.id);
  }, [current?.id, isMine, onViewed]);

  // Auto-advance timer for text & image statuses
  useEffect(() => {
    if (!current || showViewers) return undefined;
    if (current.status_type === "video") {
      setProgress(0);
      return undefined;
    }

    setProgress(0);
    const duration = 5000;
    const step = 50;
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + (step / duration) * 100;
        if (next >= 100) {
          clearInterval(timer);
          if (index < statuses.length - 1) {
            setIndex((i) => i + 1);
          } else {
            onClose();
          }
          return 100;
        }
        return next;
      });
    }, step);
    return () => clearInterval(timer);
  }, [current?.id, current?.status_type, index, statuses.length, showViewers, onClose]);

  if (!group || !current) return null;

  const goPrev = () => {
    if (index > 0) setIndex((i) => i - 1);
    else setProgress(0);
  };

  const goNext = () => {
    if (index < statuses.length - 1) setIndex((i) => i + 1);
    else onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col justify-between animate-fade-in">
      {/* Progress bars */}
      <div className="absolute top-0 inset-x-0 z-20 p-3 pt-4 cx-safe-top bg-gradient-to-b from-black/70 to-transparent">
        <div className="flex gap-1 mb-3">
          {statuses.map((st, i) => (
            <div key={st.id} className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-75"
                style={{
                  width: i < index ? "100%" : i === index ? `${progress}%` : "0%",
                }}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar user={group.user} size="sm" />
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">
                {isMine ? "My Status" : group.display_name || group.user?.name}
              </div>
              <div className="text-[11px] text-white/75 tabular-nums">
                {formatListTime(current.created_at)} &bull; {formatTime(current.created_at)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isMine && (
              <button
                type="button"
                onClick={() => onDelete?.(current.id)}
                title="Delete status"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-rose-500 flex items-center justify-center transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Stage */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden">
        {current.status_type === "text" ? (
          <div
            className={`w-full h-full bg-gradient-to-br ${STATUS_GRADIENTS[current.bg_color] || STATUS_GRADIENTS.emerald} flex items-center justify-center p-8 text-center`}
          >
            <p className="text-white text-2xl sm:text-4xl font-bold max-w-xl leading-snug break-words whitespace-pre-wrap">
              {current.text}
            </p>
          </div>
        ) : current.status_type === "video" ? (
          <video
            src={current.media_url}
            autoPlay
            playsInline
            controls
            onEnded={goNext}
            onTimeUpdate={(e) => {
              const { currentTime, duration } = e.currentTarget;
              if (duration > 0) setProgress((currentTime / duration) * 100);
            }}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <img
            src={current.media_url}
            alt={current.text || "Status"}
            className="max-h-full max-w-full object-contain"
          />
        )}

        {/* Tap zones */}
        {current.status_type !== "video" && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous status"
              className="absolute left-0 top-20 bottom-20 w-1/3 z-10 cursor-pointer flex items-center justify-start pl-3 opacity-0 hover:opacity-100 transition"
            >
              <span className="w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center">
                <ChevronLeft className="w-5 h-5" />
              </span>
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next status"
              className="absolute right-0 top-20 bottom-20 w-1/3 z-10 cursor-pointer flex items-center justify-end pr-3 opacity-0 hover:opacity-100 transition"
            >
              <span className="w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center">
                <ChevronRight className="w-5 h-5" />
              </span>
            </button>
          </>
        )}
      </div>

      {/* Bottom caption + viewers / reply */}
      <div className="relative z-20 p-4 pb-6 cx-safe-bottom bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white flex flex-col items-center gap-3">
        {current.status_type !== "text" && current.text && (
          <p className="text-sm text-center max-w-lg bg-black/40 px-4 py-1.5 rounded-full backdrop-blur">
            {current.text}
          </p>
        )}

        {isMine ? (
          <button
            type="button"
            onClick={() => setShowViewers((v) => !v)}
            className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold flex items-center gap-1.5 backdrop-blur transition"
          >
            <Eye className="w-4 h-4" />
            {current.views_count || 0} view{current.views_count === 1 ? "" : "s"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onClose();
              onReply?.(group.user);
            }}
            className="px-5 py-2 rounded-full bg-cx-emerald hover:bg-[#029977] text-xs font-semibold flex items-center gap-1.5 shadow-lg transition"
          >
            <MessageCircle className="w-4 h-4" />
            Reply in chat
          </button>
        )}

        {/* Viewers drawer for own status */}
        {isMine && showViewers && (
          <div className="w-full max-w-sm rounded-2xl bg-[#111b21]/95 border border-white/15 backdrop-blur-xl p-3 max-h-52 overflow-y-auto cx-scroll animate-slide-up">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60 mb-2 px-1">
              Viewed by ({current.viewers?.length || 0})
            </div>
            {(current.viewers || []).length === 0 ? (
              <p className="text-xs text-white/60 text-center py-3">
                Nobody has viewed this status yet.
              </p>
            ) : (
              <div className="space-y-1">
                {current.viewers.map((v) => (
                  <div key={v.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl">
                    <Avatar user={v.viewer} size="xs" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{v.viewer?.name}</div>
                      <div className="text-[10.5px] text-white/60 tabular-nums">
                        {formatTime(v.viewed_at)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
