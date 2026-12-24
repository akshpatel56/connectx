import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
} from "lucide-react";
import BrandLogo from "./BrandLogo";
import { api, setSession } from "../lib/api";

const COUNTRY_CODES = [
  { code: "+91", label: "IN +91" },
  { code: "+1", label: "US +1" },
  { code: "+44", label: "UK +44" },
  { code: "+971", label: "AE +971" },
  { code: "+61", label: "AU +61" },
];

export default function AuthScreen({ onAuthenticated }) {
  const [step, setStep] = useState("phone"); // phone | otp | profile
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneInput, setPhoneInput] = useState("");
  const [fullPhone, setFullPhone] = useState("");

  // OTP state
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [demoOtp, setDemoOtp] = useState("");
  const [smsSent, setSmsSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const otpRefs = useRef([]);

  // New-user profile onboarding state
  const [pendingTokens, setPendingTokens] = useState(null);
  const [pendingUser, setPendingUser] = useState(null);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("Hey there! I am using ConnectX.");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setInterval(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  useEffect(() => {
    if (step === "otp") {
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
    }
  }, [step]);

  const requestOtp = async (targetPhone) => {
    setError("");
    setLoading(true);
    try {
      const res = await api.sendOTP(targetPhone);
      setFullPhone(res.phone || targetPhone);
      setSmsSent(Boolean(res.sms_sent));
      setDemoOtp(res.demo_otp || "");
      setOtpDigits(["", "", "", "", "", ""]);
      setResendIn(20);
      setStep("otp");
    } catch (err) {
      setError(err.message || "Could not send OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    const cleaned = phoneInput.replace(/[^\d+]/g, "");
    if (!cleaned || cleaned.replace(/\D/g, "").length < 7) {
      setError("Please enter a valid mobile number.");
      return;
    }
    const formatted = cleaned.startsWith("+") ? cleaned : `${countryCode}${cleaned}`;
    await requestOtp(formatted);
  };

  const handleOtpChange = (idx, rawVal) => {
    const val = rawVal.replace(/\D/g, "");
    if (val.length > 1) {
      // Handle pasting all 6 digits at once
      const next = [...otpDigits];
      val
        .slice(0, 6)
        .split("")
        .forEach((ch, i) => {
          if (idx + i < 6) next[idx + i] = ch;
        });
      setOtpDigits(next);
      const focusIdx = Math.min(5, idx + val.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[idx] = val;
    setOtpDigits(next);
    if (val && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx, e) => {
    if (e.key === "Backspace" && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    const code = otpDigits.join("");
    if (code.length !== 6) {
      setError("Please enter the complete 6-digit OTP.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await api.verifyOTP(fullPhone, code);
      if (res.is_new_user) {
        // Save session so PATCH /api/auth/me/ works cleanly for profile setup
        setSession(res.user, res.tokens);
        setPendingUser(res.user);
        setPendingTokens(res.tokens);
        setStep("profile");
      } else {
        onAuthenticated(res.user, res.tokens);
      }
    } catch (err) {
      setError(err.message || "Invalid OTP code.");
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("about", about.trim() || "Hey there! I am using ConnectX.");
      if (avatarFile) fd.append("profile_image", avatarFile);
      const updatedUser = await api.updateProfile(fd);
      onAuthenticated(updatedUser, pendingTokens);
    } catch (err) {
      setError(err.message || "Could not save profile.");
    } finally {
      setLoading(false);
    }
  };

  const autofillDemoOtp = () => {
    if (!demoOtp || demoOtp.length !== 6) return;
    setOtpDigits(demoOtp.split(""));
    otpRefs.current[5]?.focus();
  };

  return (
    <div className="min-h-[100dvh] w-full bg-cx-app text-cx-ink flex items-center justify-center p-3.5 sm:p-6 overflow-y-auto relative">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[30rem] h-[30rem] rounded-full bg-cx-emerald/15 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-cx-panel border border-cx-border shadow-glass p-6 sm:p-8 my-auto animate-slide-up">
        {/* Clean brand header */}
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo size={52} />
          <h1 className="mt-3 text-2xl font-bold tracking-tight">ConnectX</h1>
        </div>

        {/* Step Indicator Dots */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <span className={`h-1.5 rounded-full transition-all ${step === "phone" ? "w-6 bg-cx-emerald" : "w-1.5 bg-cx-emerald/40"}`} />
          <span className={`h-1.5 rounded-full transition-all ${step === "otp" ? "w-6 bg-cx-emerald" : step === "profile" ? "w-1.5 bg-cx-emerald/40" : "w-1.5 bg-cx-border"}`} />
          <span className={`h-1.5 rounded-full transition-all ${step === "profile" ? "w-6 bg-cx-emerald" : "w-1.5 bg-cx-border"}`} />
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs font-medium text-rose-500 dark:text-rose-400">
            {error}
          </div>
        )}

        {/* STEP 1: Enter Mobile Number */}
        {step === "phone" && (
          <form onSubmit={handlePhoneSubmit} className="space-y-5">
            <div className="text-center">
              <h2 className="text-lg font-bold tracking-tight">
                Enter your mobile number
              </h2>
              <p className="text-xs text-cx-muted mt-1 leading-relaxed">
                We&apos;ll send a 6-digit OTP to verify your number and open your account automatically.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-cx-muted block mb-1.5">
                Mobile Number
              </label>
              <div className="flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-[90px] shrink-0 rounded-xl bg-cx-elevated border border-cx-border px-2 py-3 text-sm font-medium outline-none focus:border-cx-emerald transition"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1 min-w-0">
                  <Phone className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    autoFocus
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Enter mobile number"
                    required
                    className="w-full rounded-xl bg-cx-elevated border border-cx-border pl-9 pr-3 py-3 text-sm tabular-nums outline-none focus:border-cx-emerald focus:ring-2 focus:ring-cx-emerald/20 transition"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-cx-emerald hover:bg-[#029977] active:scale-[0.99] text-white font-semibold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {loading ? "Sending OTP..." : "Send OTP"}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-cx-subtle pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-cx-emerald" />
              <span>Passwordless &bull; Fast &bull; Secure</span>
            </div>
          </form>
        )}

        {/* STEP 2: Verify 6-Digit OTP */}
        {step === "otp" && (
          <form onSubmit={handleOtpSubmit} className="space-y-5">
            <div className="text-center">
              <h2 className="text-lg font-bold tracking-tight">Verify OTP</h2>
              <p className="text-xs text-cx-muted mt-1">
                {smsSent
                  ? "Enter the 6-digit SMS code sent to"
                  : "Enter the 6-digit verification code for"}{" "}
                <strong className="text-cx-ink tabular-nums">{fullPhone}</strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setError("");
                }}
                className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-cx-emerald hover:underline"
              >
                <ArrowLeft className="w-3 h-3" /> Change number
              </button>
            </div>

            {/* Clean OTP Display banner when real SMS provider isn't configured yet */}
            {!smsSent && demoOtp && (
              <div className="rounded-2xl bg-cx-emerald/10 border border-cx-emerald/30 px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-cx-emerald">
                    Your OTP Code
                  </div>
                  <div className="text-lg font-extrabold tracking-[0.22em] tabular-nums text-cx-ink">
                    {demoOtp}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={autofillDemoOtp}
                  className="px-3 py-1.5 rounded-xl bg-cx-emerald hover:bg-[#029977] text-white text-xs font-semibold shrink-0 transition"
                >
                  Auto-fill
                </button>
              </div>
            )}

            {/* 6-digit OTP Boxes */}
            <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  type="tel"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  className="h-12 sm:h-14 w-full text-center text-lg sm:text-xl font-bold tabular-nums rounded-xl bg-cx-elevated border border-cx-border outline-none focus:border-cx-emerald focus:ring-2 focus:ring-cx-emerald/25 transition"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={loading || otpDigits.join("").length !== 6}
              className="w-full py-3 rounded-xl bg-cx-emerald hover:bg-[#029977] active:scale-[0.99] text-white font-semibold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {loading ? "Verifying..." : "Verify & Continue"}
            </button>

            <div className="text-center text-xs text-cx-muted">
              {resendIn > 0 ? (
                <span className="tabular-nums">Resend OTP in {resendIn}s</span>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => requestOtp(fullPhone)}
                  className="inline-flex items-center gap-1.5 font-semibold text-cx-emerald hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Resend OTP
                </button>
              )}
            </div>

            {!smsSent && (
              <p className="text-[10.5px] text-center text-cx-subtle leading-relaxed">
                SMS gateway not connected yet — OTP is shown above for instant login. Add{" "}
                <code>FAST2SMS_API_KEY</code> or <code>TWILIO_*</code> on Render for real SMS delivery.
              </p>
            )}
          </form>
        )}

        {/* STEP 3: First-Time Profile Setup */}
        {step === "profile" && (
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div className="text-center mb-2">
              <h2 className="text-lg font-bold tracking-tight">Profile Setup</h2>
              <p className="text-xs text-cx-muted mt-1">
                Verified <strong className="text-cx-emerald tabular-nums">{fullPhone}</strong>! Add your name and photo to get started.
              </p>
            </div>

            <div className="flex flex-col items-center">
              <label className="relative cursor-pointer group">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Profile preview"
                    className="w-20 h-20 rounded-full object-cover ring-2 ring-cx-emerald"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-cx-elevated border-2 border-dashed border-cx-border flex flex-col items-center justify-center text-cx-muted group-hover:border-cx-emerald group-hover:text-cx-emerald transition">
                    <Camera className="w-6 h-6" />
                    <span className="text-[10px] font-medium mt-0.5">Add photo</span>
                  </div>
                )}
              </label>
            </div>

            <div>
              <label className="text-xs font-semibold text-cx-muted block mb-1.5">
                Your Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-cx-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  required
                  className="w-full rounded-xl bg-cx-elevated border border-cx-border pl-9 pr-3 py-2.5 text-sm outline-none focus:border-cx-emerald focus:ring-2 focus:ring-cx-emerald/20 transition"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-cx-muted block mb-1.5">
                About (optional)
              </label>
              <input
                type="text"
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Hey there! I am using ConnectX."
                className="w-full rounded-xl bg-cx-elevated border border-cx-border px-3.5 py-2.5 text-sm outline-none focus:border-cx-emerald transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-cx-emerald hover:bg-[#029977] active:scale-[0.99] text-white font-semibold text-sm shadow-lg shadow-emerald-500/20 transition disabled:opacity-60"
            >
              {loading ? "Saving..." : "Start Using ConnectX"}
            </button>

            <button
              type="button"
              onClick={() => onAuthenticated(pendingUser, pendingTokens)}
              className="w-full py-2 text-xs font-semibold text-cx-muted hover:text-cx-ink transition"
            >
              Skip for now
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
