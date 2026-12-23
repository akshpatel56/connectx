import React, { useRef, useState } from "react";
import { Film, Image as ImageIcon, Send, Type, X } from "lucide-react";
import { STATUS_GRADIENTS, STATUS_SWATCH_LIST } from "./statusThemes";
import { api } from "../lib/api";

export default function CreateStatusModal({ open, onClose, onCreated, onToast }) {
  const [mode, setMode] = useState("text"); // text | media
  const [text, setText] = useState("");
  const [bgColor, setBgColor] = useState("emerald");
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef(null);

  if (!open) return null;

  const reset = () => {
    setText("");
    setBgColor("emerald");
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setMediaFile(null);
    setMediaPreview(null);
    setMode("text");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      onToast?.("File must be smaller than 20 MB.", "error");
      return;
    }
    if (mediaPreview) URL.revokeObjectURL(mediaPreview);
    setMediaFile(file);
    setMediaPreview(URL.createObjectURL(file));
    setMode("media");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === "text" && !text.trim()) {
      onToast?.("Write something for your status.", "error");
      return;
    }
    if (mode === "media" && !mediaFile) {
      onToast?.("Pick a photo or video.", "error");
      return;
    }
    setPosting(true);
    try {
      const fd = new FormData();
      if (mode === "text") {
        fd.append("text", text.trim());
        fd.append("bg_color", bgColor);
      } else {
        fd.append("media", mediaFile);
        if (text.trim()) fd.append("text", text.trim());
      }
      await api.createStatus(fd);
      onToast?.("Status posted! Visible for 24 hours.", "success");
      onCreated?.();
      handleClose();
    } catch (err) {
      onToast?.(err.message || "Could not post status.", "error");
    } finally {
      setPosting(false);
    }
  };

  const isVideo = mediaFile?.type?.startsWith("video/");

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      onClick={handleClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-cx-panel border border-cx-border shadow-glass overflow-hidden animate-slide-up flex flex-col max-h-[90dvh]"
      >
        <div className="px-5 py-3.5 border-b border-cx-border flex items-center justify-between">
          <h3 className="text-sm font-bold">Add Status Update</h3>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-xl hover:bg-cx-hover flex items-center justify-center text-cx-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="px-4 pt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setMode("text")}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
              mode === "text"
                ? "bg-cx-emerald/15 border-cx-emerald text-cx-emerald"
                : "bg-cx-elevated border-cx-border text-cx-muted"
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Text Status
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("media");
              if (!mediaFile) fileRef.current?.click();
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
              mode === "media"
                ? "bg-cx-emerald/15 border-cx-emerald text-cx-emerald"
                : "bg-cx-elevated border-cx-border text-cx-muted"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Photo / Video
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFile}
          className="hidden"
        />

        {/* Preview Stage */}
        <div className="p-4 flex-1 flex flex-col gap-3 min-h-[240px]">
          {mode === "text" ? (
            <>
              <div
                className={`flex-1 min-h-[220px] rounded-2xl bg-gradient-to-br ${STATUS_GRADIENTS[bgColor] || STATUS_GRADIENTS.emerald} p-5 flex items-center justify-center shadow-inner`}
              >
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={500}
                  placeholder="Type a status..."
                  rows={4}
                  autoFocus
                  className="w-full bg-transparent text-white placeholder:text-white/60 text-center text-xl font-bold outline-none resize-none"
                />
              </div>
              <div className="flex items-center justify-center gap-2">
                {STATUS_SWATCH_LIST.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => setBgColor(sw.id)}
                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${sw.cls} border-2 transition ${
                      bgColor === sw.id ? "border-white scale-110 shadow-md" : "border-transparent"
                    }`}
                    aria-label={sw.id}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col gap-3">
              {mediaPreview ? (
                <div className="relative rounded-2xl overflow-hidden bg-black flex items-center justify-center max-h-64">
                  {isVideo ? (
                    <video
                      src={mediaPreview}
                      controls
                      className="max-h-64 w-full object-contain"
                    />
                  ) : (
                    <img
                      src={mediaPreview}
                      alt="Status preview"
                      className="max-h-64 w-full object-contain"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="absolute bottom-2 right-2 px-3 py-1 rounded-full bg-black/60 text-white text-[11px] font-semibold backdrop-blur"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex-1 min-h-[200px] rounded-2xl border-2 border-dashed border-cx-border hover:border-cx-emerald bg-cx-elevated flex flex-col items-center justify-center gap-2 text-cx-muted hover:text-cx-emerald transition"
                >
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-6 h-6" />
                    <Film className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-semibold">Tap to choose photo or video</span>
                  <span className="text-[10.5px] opacity-70">Max 20 MB • Visible for 24 hours</span>
                </button>
              )}

              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={250}
                placeholder="Add a caption (optional)..."
                className="w-full rounded-xl bg-cx-elevated border border-cx-border px-3.5 py-2 text-sm outline-none focus:border-cx-emerald"
              />
            </div>
          )}
        </div>

        <div className="p-4 border-t border-cx-border flex items-center justify-between">
          <span className="text-[11px] text-cx-muted">
            Visible only to saved contacts (24h)
          </span>
          <button
            type="submit"
            disabled={posting || (mode === "text" ? !text.trim() : !mediaFile)}
            className="px-4 py-2 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {posting ? "Posting..." : "Post Status"}
          </button>
        </div>
      </form>
    </div>
  );
}
