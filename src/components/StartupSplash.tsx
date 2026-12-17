import React, { useEffect, useState } from "react";
import { useTerminalStore } from "../store/useTerminalStore";
import { TRANSLATIONS } from "../utils/i18n";

interface Props {
  onDone: () => void;
}

export const StartupSplash: React.FC<Props> = ({ onDone }) => {
  const language = useTerminalStore((s) => s.language);
  const t = TRANSLATIONS[language];
  const [fading, setFading] = useState(false);

  const finish = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(onDone, 360);
  };

  useEffect(() => {
    const autoFinish = window.setTimeout(finish, 2150);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === " " || e.key === "Enter") {
        finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(autoFinish);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      onClick={finish}
      className={`fixed inset-0 z-[100] bg-[var(--oc-bg)] flex items-center justify-center overflow-hidden select-none cursor-pointer transition-all duration-350 ease-out ${
        fading
          ? "opacity-0 scale-[1.015] pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      {/* Subtle Ambient Glow */}
      <div
        className="pointer-events-none absolute w-[540px] h-[540px] rounded-full blur-[130px] opacity-20"
        style={{
          background:
            "radial-gradient(circle, var(--oc-accent) 0%, #089981 55%, transparent 75%)",
        }}
      />

      {/* Minimalist Horizon Pulse Line */}
      <svg
        viewBox="0 0 1000 220"
        className="pointer-events-none absolute w-[92%] max-w-[960px] h-auto"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ocSplashGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2962ff" stopOpacity="0" />
            <stop offset="35%" stopColor="#2962ff" stopOpacity="0.9" />
            <stop offset="70%" stopColor="#089981" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#089981" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M 20 145 L 180 145 L 250 118 L 320 132 L 410 88 L 485 112 L 575 62 L 665 86 L 760 44 L 845 64 L 980 34"
          stroke="url(#ocSplashGrad)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="oc-splash-line"
        />
      </svg>

      {/* Center Brand Lockup */}
      <div className="relative z-10 flex flex-col items-center gap-5">
        <div className="flex items-center gap-4">
          <div className="oc-splash-logo w-14 h-14 rounded-2xl bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] flex items-center justify-center shadow-[0_12px_40px_rgba(41,98,255,0.28)]">
            <svg
              viewBox="0 0 24 24"
              className="w-[56%] h-[56%]"
              fill="currentColor"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect
                x="3"
                y="12"
                width="4"
                height="8"
                rx="1.5"
                opacity="0.65"
                className="oc-splash-bar-1"
              />
              <rect
                x="10"
                y="7"
                width="4"
                height="13"
                rx="1.5"
                opacity="0.85"
                className="oc-splash-bar-2"
              />
              <rect
                x="17"
                y="4"
                width="4"
                height="16"
                rx="1.5"
                className="oc-splash-bar-3"
              />
            </svg>
          </div>

          <div className="oc-splash-word flex flex-col">
            <span className="text-3xl sm:text-4xl font-semibold text-[var(--oc-text)] tracking-tight leading-none">
              OmniChart
            </span>
            <span className="text-[11px] font-mono uppercase tracking-[0.22em] text-[var(--oc-muted)] mt-1.5">
              Market Terminal
            </span>
          </div>
        </div>

        {/* Hairline Progress Bar */}
        <div className="w-40 h-[2px] rounded-full bg-[var(--oc-border)]/70 overflow-hidden">
          <div className="oc-splash-progress h-full w-full rounded-full bg-gradient-to-r from-[var(--oc-accent)] to-[#089981]" />
        </div>
      </div>

      {/* Subtle Skip Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          finish();
        }}
        className="absolute bottom-6 right-8 px-3.5 py-1.5 rounded-full bg-[var(--oc-surface)]/80 hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
      >
        {t.skip}
      </button>
    </div>
  );
};
