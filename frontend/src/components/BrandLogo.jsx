import React from "react";

export default function BrandLogo({ size = 36, className = "" }) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#25D366] via-[#00A884] to-[#00745C] shadow-lg shadow-emerald-500/20 ${className}`}
    >
      <svg
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M16 4C9.373 4 4 8.925 4 15c0 2.382.833 4.588 2.25 6.39L5 27.5l6.45-1.69A12.95 12.95 0 0016 26c6.627 0 12-4.925 12-11S22.627 4 16 4z"
          fill="white"
          fillOpacity="0.96"
        />
        <path
          d="M11.6 11.4l8.8 7.2M20.4 11.4l-8.8 7.2"
          stroke="#008069"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
