import React, { useEffect, useRef, useState } from "react";

interface AnimatedTickerNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  signed?: boolean; // prepends + or - automatically based on value >= 0
  decimals?: number;
  locale?: string;
  className?: string;
  flashOnChange?: boolean;
}

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

const DigitWheel: React.FC<{ digit: number }> = ({ digit }) => {
  return (
    <span className="inline-block h-[1.15em] overflow-hidden align-top leading-[1.15em]">
      <span
        className="inline-flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
        style={{ transform: `translateY(-${digit * 10}%)` }}
      >
        {DIGITS.map((d) => (
          <span key={d} className="h-[1.15em] leading-[1.15em] block">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
};

export const AnimatedTickerNumber: React.FC<AnimatedTickerNumberProps> = ({
  value,
  prefix = "",
  suffix = "",
  signed = false,
  decimals = 2,
  locale = "nl-NL",
  className = "",
  flashOnChange = true,
}) => {
  const prevValRef = useRef<number>(value);
  const [tickDir, setTickDir] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    const prev = prevValRef.current;
    if (Math.abs(value - prev) > 1e-6) {
      if (flashOnChange) {
        setTickDir(value > prev ? "up" : "down");
        const timer = window.setTimeout(() => setTickDir(null), 650);
        prevValRef.current = value;
        return () => clearTimeout(timer);
      }
      prevValRef.current = value;
    }
  }, [value, flashOnChange]);

  const absFormatted = Math.abs(value).toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const signStr = signed ? (value >= 0 ? "+" : "-") : value < 0 ? "-" : "";
  const fullText = `${signStr}${prefix}${absFormatted}${suffix}`;

  const flashClass =
    tickDir === "up"
      ? "text-[#089981] drop-shadow-[0_0_8px_rgba(8,153,129,0.45)]"
      : tickDir === "down"
      ? "text-[#f23645] drop-shadow-[0_0_8px_rgba(242,54,69,0.45)]"
      : "";

  return (
    <span
      className={`inline-flex items-baseline tabular-nums transition-colors duration-300 ${flashClass} ${className}`}
    >
      {fullText.split("").map((ch, idx) => {
        if (ch >= "0" && ch <= "9") {
          return <DigitWheel key={`d-${idx}`} digit={Number(ch)} />;
        }
        return (
          <span key={`c-${idx}`} className="inline-block leading-[1.15em]">
            {ch === " " ? "\u00A0" : ch}
          </span>
        );
      })}
    </span>
  );
};
