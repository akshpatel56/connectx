import React from "react";
import { Download, X } from "lucide-react";

export default function MediaLightbox({ media, onClose }) {
  if (!media?.url) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute -top-12 right-0 flex items-center gap-2">
          <a
            href={media.url}
            download={media.name || "image"}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
            title="Download"
          >
            <Download className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <img
          src={media.url}
          alt={media.name || "Preview"}
          className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-glass"
        />
        {media.name && (
          <p className="mt-3 text-xs text-slate-300 font-medium">{media.name}</p>
        )}
      </div>
    </div>
  );
}
