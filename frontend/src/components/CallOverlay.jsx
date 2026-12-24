import React from "react";
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import Avatar from "./Avatar";
import { formatDuration } from "../lib/format";

export default function CallOverlay({
  callState,
  audioBlocked,
  micWarning,
  onEnableAudio,
  remoteVideoRef,
  localVideoRef,
  onAccept,
  onReject,
  onEnd,
  onToggleMute,
  onToggleCamera,
  onToggleMinimize,
}) {
  if (!callState) return null;

  const {
    direction,
    callType,
    status,
    peer,
    muted,
    cameraOff,
    minimized,
    duration,
    endedReason,
  } = callState;

  const isVideo = callType === "video";
  const showLiveVideo = isVideo && (status === "connected" || status === "connecting");

  const statusText =
    status === "ended"
      ? endedReason || "Call ended"
      : status === "connected"
      ? formatDuration(duration)
      : status === "connecting"
      ? "Connecting media..."
      : direction === "incoming"
      ? `Incoming ${isVideo ? "Video" : "Voice"} Call`
      : `Calling via WebRTC (${isVideo ? "Video" : "Audio"})...`;

  // Minimized floating pill during active call
  if (minimized && status !== "ringing") {
    return (
      <div className="fixed bottom-5 right-5 z-50 rounded-2xl bg-[#101c22]/95 text-white border border-white/15 shadow-glass backdrop-blur-xl px-4 py-3 flex items-center gap-3 animate-slide-up">
        <Avatar user={peer} size="sm" />
        <div className="min-w-[110px]">
          <div className="text-xs font-bold truncate flex items-center gap-1.5">
            {isVideo && <Video className="w-3 h-3 text-[#25D366]" />}
            {peer?.name}
          </div>
          <div className="text-[11px] text-[#25D366] tabular-nums">{statusText}</div>
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
            muted ? "bg-rose-500 text-white" : "bg-white/10 hover:bg-white/20"
          }`}
          title={muted ? "Unmute" : "Mute"}
        >
          {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleMinimize}
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          title="Expand call"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onEnd}
          className="w-8 h-8 rounded-full bg-rose-500 hover:bg-rose-600 flex items-center justify-center transition"
          title="End call"
        >
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center animate-fade-in ${showLiveVideo ? "p-0 sm:p-4" : "p-4"}`}>
      <div
        className={`relative overflow-hidden text-white border border-white/15 shadow-glass animate-slide-up ${
          showLiveVideo
            ? "w-full h-[100dvh] sm:h-[78vh] sm:max-w-4xl rounded-none sm:rounded-3xl bg-[#071116]"
            : "w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#13252d] via-[#0e1b21] to-[#0a1317] p-6 sm:p-7 flex flex-col items-center text-center"
        }`}
      >
        {/* Remote Video Stream (muted because remoteAudioRef plays unified audio cleanly) */}
        {isVideo && (
          <video
            ref={remoteVideoRef}
            autoPlay
            muted
            playsInline
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
              showLiveVideo ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />
        )}

        {/* Fallback button only if mobile browser blocked autoplay audio */}
        {audioBlocked && status === "connected" && (
          <button
            type="button"
            onClick={onEnableAudio}
            className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-amber-500 text-black text-xs font-bold shadow-glass flex items-center gap-1.5 animate-pulse"
          >
            <Volume2 className="w-4 h-4" />
            Tap to turn on sound
          </button>
        )}

        {/* Live microphone warning if OS/browser muted or disconnected the mic */}
        {micWarning && status !== "ended" && status !== "ringing" && (
          <div className="absolute top-28 left-1/2 -translate-x-1/2 z-30 max-w-[90%] px-3.5 py-1.5 rounded-full bg-rose-500/90 text-white text-[11px] font-semibold shadow-glass flex items-center gap-1.5 text-center">
            <MicOff className="w-3.5 h-3.5 shrink-0" />
            <span>{micWarning}</span>
          </div>
        )}

        {/* Scrim gradient over video */}
        {showLiveVideo && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/45" />
        )}

        {/* Local video PiP */}
        {isVideo && status !== "ringing" && status !== "ended" && (
          <div
            className={`absolute right-3 sm:right-4 z-20 rounded-2xl overflow-hidden border border-white/25 shadow-glass bg-[#0f1d24] transition-all ${
              showLiveVideo
                ? "bottom-24 w-28 h-36 sm:w-44 sm:h-32"
                : "hidden"
            }`}
          >
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover scale-x-[-1] ${
                cameraOff ? "opacity-0" : "opacity-100"
              }`}
            />
            {cameraOff && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-[10px] text-slate-300 gap-1">
                <VideoOff className="w-4 h-4 text-rose-400" />
                Camera Off
              </div>
            )}
          </div>
        )}

        {/* Top Bar */}
        {showLiveVideo ? (
          <div className="absolute top-4 inset-x-4 z-20 flex items-center justify-between">
            <div className="flex items-center gap-2.5 bg-black/40 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-2xl">
              <Avatar user={peer} size="xs" />
              <div className="text-left">
                <div className="text-xs font-bold leading-tight">{peer?.name}</div>
                <div className="text-[11px] text-[#25D366] tabular-nums leading-tight">
                  {statusText}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMinimize}
              title="Minimize call"
              className="w-9 h-9 rounded-xl bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center transition"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            {status !== "ringing" && status !== "ended" && (
              <button
                type="button"
                onClick={onToggleMinimize}
                title="Minimize call"
                className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition z-20"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            )}

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00A884]/20 text-[#25D366] text-[11px] font-semibold tracking-wide uppercase">
              {isVideo ? <Video className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
              ConnectX WebRTC {isVideo ? "Video" : "Audio"}
            </span>

            {/* Pulsing avatar rings */}
            <div className="relative my-8 flex items-center justify-center">
              {(status === "ringing" || status === "calling" || status === "connected") && (
                <>
                  <span className="absolute w-28 h-28 rounded-full border-2 border-[#00A884]/50 animate-pulse-ring" />
                  <span
                    className="absolute w-28 h-28 rounded-full border-2 border-[#25D366]/35 animate-pulse-ring"
                    style={{ animationDelay: "0.7s" }}
                  />
                </>
              )}
              <div className="relative z-10 ring-4 ring-[#00A884]/40 rounded-full">
                <Avatar user={peer} size="xl" />
              </div>
            </div>

            <h3 className="text-xl font-bold tracking-tight">{peer?.name || "Unknown"}</h3>
            <p className="text-xs text-slate-400 tabular-nums mt-1">{peer?.phone}</p>

            <div className="mt-3 flex items-center justify-center gap-2 h-6">
              {status === "connected" && (
                <div className="flex items-end gap-0.5 h-4">
                  <span className="w-1 h-full bg-[#25D366] rounded-full wave-bar origin-bottom" />
                  <span className="w-1 h-full bg-[#25D366] rounded-full wave-bar origin-bottom" />
                  <span className="w-1 h-full bg-[#25D366] rounded-full wave-bar origin-bottom" />
                  <span className="w-1 h-full bg-[#25D366] rounded-full wave-bar origin-bottom" />
                  <span className="w-1 h-full bg-[#25D366] rounded-full wave-bar origin-bottom" />
                </div>
              )}
              <span
                className={`text-sm font-semibold tabular-nums ${
                  status === "ended" ? "text-rose-400" : "text-[#25D366]"
                }`}
              >
                {statusText}
              </span>
            </div>
          </>
        )}

        {/* Action controls */}
        <div
          className={
            showLiveVideo
              ? "absolute bottom-5 inset-x-0 z-20 flex items-center justify-center gap-4"
              : "mt-8 flex items-center justify-center gap-4"
          }
        >
          {direction === "incoming" && status === "ringing" ? (
            <>
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReject}
                  className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 active:scale-95 flex items-center justify-center shadow-lg shadow-rose-500/30 transition"
                >
                  <PhoneOff className="w-6 h-6" />
                </button>
                <span className="text-[11px] text-slate-300">Decline</span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={onAccept}
                  className="w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] active:scale-95 flex items-center justify-center shadow-lg shadow-emerald-500/30 transition"
                >
                  {isVideo ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
                </button>
                <span className="text-[11px] text-slate-300">Accept</span>
              </div>
            </>
          ) : status !== "ended" ? (
            <>
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md transition ${
                    muted
                      ? "bg-white text-[#111b21]"
                      : "bg-white/20 hover:bg-white/30 text-white"
                  }`}
                  title={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                {!showLiveVideo && (
                  <span className="text-[11px] text-slate-300">
                    {muted ? "Unmute" : "Mute"}
                  </span>
                )}
              </div>

              {isVideo && (
                <div className="flex flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md transition ${
                      cameraOff
                        ? "bg-white text-[#111b21]"
                        : "bg-white/20 hover:bg-white/30 text-white"
                    }`}
                    title={cameraOff ? "Turn Camera On" : "Turn Camera Off"}
                  >
                    {cameraOff ? (
                      <VideoOff className="w-5 h-5" />
                    ) : (
                      <Video className="w-5 h-5" />
                    )}
                  </button>
                  {!showLiveVideo && (
                    <span className="text-[11px] text-slate-300">
                      {cameraOff ? "Cam On" : "Cam Off"}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={onEnd}
                  className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 active:scale-95 flex items-center justify-center shadow-lg shadow-rose-500/30 transition"
                  title="End call"
                >
                  <PhoneOff className="w-6 h-6" />
                </button>
                {!showLiveVideo && (
                  <span className="text-[11px] text-slate-300">End</span>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
