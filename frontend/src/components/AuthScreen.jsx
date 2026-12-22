import React, { useState } from "react";
import {
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MessageSquare,
  Phone,
  PhoneCall,
  ShieldCheck,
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
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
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
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-cx-app text-cx-ink flex items-center justify-center p-4 lg:p-8 overflow-y-auto relative">
      {/* Ambient emerald glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 w-96 h-96 rounded-full bg-cx-emerald/15 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-teal-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-cx-panel border border-cx-border shadow-glass animate-slide-up">
        {/* Left brand showcase */}
        <div className="lg:col-span-6 p-8 lg:p-10 bg-gradient-to-br from-[#0d1f26] via-[#0b191e] to-[#081316] text-white flex flex-col justify-between relative overflow-hidden">
          <div className="pointer-events-none absolute -right-20 -bottom-20 w-72 h-72 rounded-full bg-[#00A884]/20 blur-3xl" />

          <div>
            <div className="flex items-center gap-3">
              <BrandLogo size={42} />
              <div>
                <h1 className="text-2xl font-bold tracking-tight">ConnectX</h1>
                <p className="text-xs text-emerald-300/80 font-medium tracking-wide uppercase">
                  Messaging &bull; WebRTC Voice
                </p>
              </div>
            </div>

            <h2 className="mt-8 text-3xl lg:text-4xl font-bold leading-tight tracking-tight">
              Instant chats &amp; crystal-clear{" "}
              <span className="text-[#25D366]">internet calls.</span>
            </h2>
            <p className="mt-3 text-sm text-slate-300/90 leading-relaxed max-w-md">
              Register with your mobile number, discover friends on ConnectX,
              exchange real-time messages and media, and place direct WebRTC
              voice calls right in your browser.
            </p>

            {/* Preview mini-conversation card */}
            <div className="mt-7 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md p-4 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-xs font-bold">
                    KS
                  </div>
                  <div>
                    <div className="text-xs font-semibold">Krish Sharma</div>
                    <div className="text-[11px] text-[#25D366] flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#25D366]" />
                      Online &bull; +91 91234 56789
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00A884]/20 text-[#25D366] text-[11px] font-medium">
                  <PhoneCall className="w-3 h-3" />
                  Voice Call
                </div>
              </div>
              <div className="flex justify-start">
                <div className="max-w-[82%] rounded-2xl rounded-tl-sm bg-white/10 px-3.5 py-2 text-xs text-slate-100">
                  Hey Aksh! Found your number on ConnectX. Ready for a voice call?
                </div>
              </div>
              <div className="flex justify-end">
                <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-[#005C4B] px-3.5 py-2 text-xs text-white flex items-center gap-2">
                  <span>Yes! Calling you via WebRTC now</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#53BDEB] shrink-0" />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-3 gap-3 text-[11px] text-slate-300/90">
            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 border border-white/10">
              <MessageSquare className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
              <span>Real-time WS</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 border border-white/10">
              <PhoneCall className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
              <span>WebRTC Voice</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 border border-white/10">
              <ShieldCheck className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
              <span>JWT Protected</span>
            </div>
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-6 p-8 lg:p-10 flex flex-col justify-center bg-cx-panel">
          <div className="flex p-1 rounded-2xl bg-cx-elevated mb-6 border border-cx-border">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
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

          <h3 className="text-xl font-bold tracking-tight">
            {mode === "login" ? "Welcome back" : "Register with mobile number"}
          </h3>
          <p className="text-sm text-cx-muted mt-1">
            {mode === "login"
              ? "Enter your registered phone number and password."
              : "Set up your ConnectX profile to chat and call instantly."}
          </p>

          {error && (
            <div className="mt-4 rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs font-medium text-rose-500 dark:text-rose-400">
              {error}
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
    </div>
  );
}
