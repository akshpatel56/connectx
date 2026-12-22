import React, { useState } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  Lock,
  Phone,
  Sparkles,
  User,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import { api } from "../lib/api";

const COUNTRY_CODES = [
  { code: "+91", label: "IN +91" },
  { code: "+1", label: "US +1" },
  { code: "+44", label: "UK +44" },
  { code: "+971", label: "AE +971" },
  { code: "+61", label: "AU +61" },
];

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // login | register
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneInput, setPhoneInput] = useState("");
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [password, setPassword] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [phoneExists, setPhoneExists] = useState(false);

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const fillDemo = (num) => {
    setMode("login");
    setCountryCode("+91");
    setPhoneInput(num);
    setPassword("password123");
    setError("");
    setPhoneExists(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setPhoneExists(false);
    const cleaned = phoneInput.replace(/[^\d+]/g, "");
    const fullPhone = cleaned.startsWith("+") ? cleaned : `${countryCode}${cleaned}`;

    if (!cleaned || cleaned.replace(/\D/g, "").length < 7) {
      setError("Please enter a valid mobile number.");
      return;
    }

    setLoading(true);
    try {
      let data;
      if (mode === "register") {
        if (!name.trim()) {
          throw new Error("Please enter your display name.");
        }
        if (password.length < 6) {
          throw new Error("Password must be at least 6 characters.");
        }
        const formData = new FormData();
        formData.append("phone", fullPhone);
        formData.append("name", name.trim());
        formData.append("password", password);
        if (about.trim()) formData.append("about", about.trim());
        if (avatarFile) formData.append("profile_image", avatarFile);
        data = await api.register(formData);
      } else {
        data = await api.login(fullPhone, password);
      }
      onAuthenticated(data.user, data.tokens);
    } catch (err) {
      const msg = err.message || "Authentication failed. Please try again.";
      setError(msg);
      if (
        mode === "register" &&
        /already (registered|exists)/i.test(msg)
      ) {
        setPhoneExists(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-cx-app text-cx-ink flex items-center justify-center p-4 overflow-y-auto relative">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[30rem] h-[30rem] rounded-full bg-cx-emerald/15 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-cx-panel border border-cx-border shadow-glass p-7 sm:p-8 animate-slide-up">
        {/* Clean brand header */}
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo size={48} />
          <h1 className="mt-3 text-2xl font-bold tracking-tight">ConnectX</h1>
        </div>

        {/* Mode toggle */}
        <div className="flex p-1 rounded-2xl bg-cx-elevated mb-6 border border-cx-border">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setPhoneExists(false);
            }}
            className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all ${
              mode === "login"
                ? "bg-cx-panel text-cx-ink shadow-sm"
                : "text-cx-muted hover:text-cx-ink"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
              setPhoneExists(false);
            }}
            className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all ${
              mode === "register"
                ? "bg-cx-panel text-cx-ink shadow-sm"
                : "text-cx-muted hover:text-cx-ink"
            }`}
          >
            Create Account
          </button>
        </div>

        <h2 className="text-lg font-bold tracking-tight">
          {mode === "login" ? "Welcome back" : "Register with mobile number"}
        </h2>
        <p className="text-xs text-cx-muted mt-1">
          {mode === "login"
            ? "Enter your registered phone number and password."
            : "Set up your ConnectX profile to chat and call instantly."}
        </p>

        {error && (
          <div className="mt-4 rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs font-medium text-rose-500 dark:text-rose-400 space-y-2">
            <p>{error}</p>
            {phoneExists && (
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                  setPhoneExists(false);
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-cx-emerald text-white font-semibold hover:bg-[#029977] transition"
              >
                Switch to Sign In &rarr;
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "register" && (
            <div className="flex items-center gap-4">
              <label className="relative cursor-pointer group shrink-0">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Preview"
                    className="w-16 h-16 rounded-full object-cover ring-2 ring-cx-emerald"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-cx-elevated border border-dashed border-cx-border flex flex-col items-center justify-center text-cx-muted group-hover:border-cx-emerald group-hover:text-cx-emerald transition-colors">
                    <Camera className="w-5 h-5" />
                    <span className="text-[9px] font-medium mt-0.5">Photo</span>
                  </div>
                )}
              </label>

              <div className="flex-1">
                <label className="text-xs font-semibold text-cx-muted block mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aksh Patel"
                    required
                    className="w-full rounded-xl bg-cx-elevated border border-cx-border pl-9 pr-3 py-2.5 text-sm outline-none focus:border-cx-emerald focus:ring-2 focus:ring-cx-emerald/20 transition"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-cx-muted block mb-1.5">
              Mobile Number
            </label>
            <div className="flex gap-2">
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="rounded-xl bg-cx-elevated border border-cx-border px-2.5 py-2.5 text-sm font-medium outline-none focus:border-cx-emerald transition"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <div className="relative flex-1">
                <Phone className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="9876543210"
                  required
                  className="w-full rounded-xl bg-cx-elevated border border-cx-border pl-9 pr-3 py-2.5 text-sm tabular-nums outline-none focus:border-cx-emerald focus:ring-2 focus:ring-cx-emerald/20 transition"
                />
              </div>
            </div>
          </div>

          {mode === "register" && (
            <div>
              <label className="text-xs font-semibold text-cx-muted block mb-1.5">
                About (optional)
              </label>
              <input
                type="text"
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Hey there! I am using ConnectX."
                className="w-full rounded-xl bg-cx-elevated border border-cx-border px-3.5 py-2.5 text-sm outline-none focus:border-cx-emerald focus:ring-2 focus:ring-cx-emerald/20 transition"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-cx-muted block mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full rounded-xl bg-cx-elevated border border-cx-border pl-9 pr-10 py-2.5 text-sm outline-none focus:border-cx-emerald focus:ring-2 focus:ring-cx-emerald/20 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-cx-subtle hover:text-cx-ink"
                aria-label="Toggle password visibility"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-cx-emerald hover:bg-[#029977] active:scale-[0.99] text-white font-semibold text-sm shadow-lg shadow-emerald-500/20 transition disabled:opacity-60"
          >
            {loading
              ? "Please wait..."
              : mode === "login"
              ? "Sign In to ConnectX"
              : "Create ConnectX Account"}
          </button>
        </form>

        {/* Quick demo switcher */}
        <div className="mt-6 pt-5 border-t border-cx-border">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cx-muted uppercase tracking-wider mb-2.5">
            <Sparkles className="w-3.5 h-3.5 text-cx-emerald" />
            Quick Demo Accounts (password123)
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo("9876543210")}
              className="text-left rounded-xl bg-cx-elevated hover:bg-cx-hover border border-cx-border px-3 py-2 transition"
            >
              <div className="text-xs font-semibold">Aksh Patel</div>
              <div className="text-[11px] text-cx-muted tabular-nums">
                +91 9876543210
              </div>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("9123456789")}
              className="text-left rounded-xl bg-cx-elevated hover:bg-cx-hover border border-cx-border px-3 py-2 transition"
            >
              <div className="text-xs font-semibold">Krish Sharma</div>
              <div className="text-[11px] text-cx-muted tabular-nums">
                +91 9123456789
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
