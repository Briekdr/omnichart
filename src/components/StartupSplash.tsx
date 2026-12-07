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
  const [ready, setReady] = useState(false);

  const finish = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(onDone, 350);
  };

  useEffect(() => {
    const safety = window.setTimeout(finish, 4000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === " " || e.key === "Enter") {
        finish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(safety);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      onClick={finish}
      className={`fixed inset-0 z-[100] bg-[#090c12] flex items-center justify-center transition-opacity duration-300 cursor-pointer ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <video
        src="/startup.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onPlaying={() => setReady(true)}
        onEnded={finish}
        onError={finish}
        className={`w-full h-full object-cover transition-opacity duration-150 ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          finish();
        }}
        className="absolute bottom-6 right-8 px-3.5 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] text-[#8b92a5] hover:text-white transition"
      >
        {t.skip}
      </button>
    </div>
  );
};
