"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";

type Stage = "email" | "otp";

export default function LoginPage() {
  const [stage, setStage] = useState<Stage>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const router = useRouter();

  function handleSendOtp() {
    if (!email.trim()) return;
    setStage("otp");
    setTimeout(() => inputRefs.current[0]?.focus(), 50);
  }

  function handleOtpChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return;
    const next = [...otp];
    next[index] = value.slice(-1);
    setOtp(next);
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handleVerify() {
    sessionStorage.setItem("email", email.trim());
    router.push("/operator");
  }

  const otpFilled = otp.every((d) => d !== "");

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="w-full max-w-md px-8 py-12 bg-gray-900 rounded-2xl shadow-xl border border-gray-800">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-white tracking-tight">
            Royal Flush Casino
          </h1>
          <p className="mt-2 text-gray-400 text-sm">
            Powered by CryptoCo
          </p>
        </div>

        {stage === "email" && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-300 mb-1.5"
              >
                Email address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSendOtp()}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>

            <button
              onClick={handleSendOtp}
              disabled={!email.trim()}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors"
            >
              Send Code
            </button>
          </div>
        )}

        {stage === "otp" && (
          <div className="space-y-6">
            <div className="text-center">
              <p className="text-gray-300 text-sm">
                We sent a 6-digit code to
              </p>
              <p className="text-white font-medium mt-0.5">{email}</p>
              <button
                onClick={() => { setStage("email"); setOtp(["","","","","",""]); }}
                className="mt-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                Change email
              </button>
            </div>

            <div className="flex justify-center gap-2">
              {otp.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => { inputRefs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(i, e)}
                  className="w-11 h-14 text-center text-xl font-bold bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              ))}
            </div>

            <button
              onClick={handleVerify}
              disabled={!otpFilled}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors"
            >
              Verify & Continue
            </button>

            <p className="text-center text-xs text-gray-500">
              Didn&apos;t receive it?{" "}
              <button className="text-indigo-400 hover:text-indigo-300">
                Resend code
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
