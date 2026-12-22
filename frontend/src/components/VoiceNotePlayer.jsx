import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { formatDuration } from "../lib/format";

const BARS = [
  30, 55, 40, 80, 60, 95, 45, 70, 50, 88, 62, 35, 75, 92, 48, 68, 42, 84, 58, 38,
];

export default function VoiceNotePlayer({ url, duration = 0, isMine = false }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration || 0);

  useEffect(() => {
    setTotalDuration(duration || 0);
  }, [duration]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
    } else {
      audio.play().catch(() => {});
    }
  };

  const handleSeek = (idx) => {
    const audio = audioRef.current;
    const dur = audio?.duration || totalDuration;
    if (!audio || !dur || !Number.isFinite(dur)) return;
    audio.currentTime = ((idx + 1) / BARS.length) * dur;
  };

  const progress =
    totalDuration > 0 && Number.isFinite(totalDuration)
      ? Math.min(1, currentTime / totalDuration)
      : 0;

  return (
    <div className="flex items-center gap-2.5 min-w-[210px] sm:min-w-[240px] py-0.5">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setTotalDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
      />

      <button
        type="button"
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition active:scale-95 ${
          isMine
            ? "bg-white/25 hover:bg-white/35 text-current"
            : "bg-cx-emerald text-white hover:bg-[#029977]"
        }`}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 flex flex-col gap-1">
        <div className="flex items-center gap-[2.5px] h-6">
          {BARS.map((h, i) => {
            const active = i / BARS.length <= progress;
            return (
              <button
                key={i}
                type="button"
                onClick={() => handleSeek(i)}
                style={{ height: `${h}%` }}
                className={`flex-1 rounded-full transition-colors min-h-[4px] ${
                  active
                    ? isMine
                      ? "bg-[#25D366] dark:bg-[#53BDEB]"
                      : "bg-cx-emerald"
                    : "bg-current opacity-25 hover:opacity-45"
                }`}
                aria-label="Seek audio"
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] opacity-75 tabular-nums">
          <span>{playing || currentTime > 0 ? formatDuration(currentTime) : "Voice note"}</span>
          <span>{formatDuration(totalDuration)}</span>
        </div>
      </div>
    </div>
  );
}
