/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
      },
      colors: {
        cx: {
          emerald: "#00A884",
          "emerald-dark": "#008069",
          "emerald-glow": "#25D366",
          app: "var(--cx-app-bg)",
          rail: "var(--cx-rail-bg)",
          panel: "var(--cx-panel-bg)",
          elevated: "var(--cx-elevated-bg)",
          hover: "var(--cx-hover-bg)",
          active: "var(--cx-active-bg)",
          chat: "var(--cx-chat-bg)",
          border: "var(--cx-border)",
          ink: "var(--cx-text-primary)",
          muted: "var(--cx-text-secondary)",
          subtle: "var(--cx-text-tertiary)",
          out: "var(--cx-bubble-out)",
          in: "var(--cx-bubble-in)",
          tick: "#53BDEB",
        },
      },
      boxShadow: {
        soft: "0 8px 30px rgba(0, 0, 0, 0.16)",
        glass: "0 20px 60px rgba(0, 0, 0, 0.35)",
      },
      animation: {
        "fade-in": "fadeIn 0.2s ease-out",
        "slide-up": "slideUp 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
        "pulse-ring": "pulseRing 1.8s cubic-bezier(0.215, 0.61, 0.355, 1) infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(10px) scale(0.98)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        pulseRing: {
          "0%": { transform: "scale(0.88)", opacity: "0.75" },
          "100%": { transform: "scale(1.55)", opacity: "0" },
        },
      },
    },
  },
  plugins: [],
};
