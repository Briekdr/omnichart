import React from "react";

interface OmniChartLogoProps {
  size?: number;
  className?: string;
}

export const OmniChartLogo: React.FC<OmniChartLogoProps> = ({
  size = 40,
  className = "",
}) => {
  const radius = size >= 32 ? "rounded-2xl" : "rounded-lg";
  return (
    <div
      style={{ width: size, height: size }}
      className={`${radius} bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] flex items-center justify-center shrink-0 shadow-sm ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-[56%] h-[56%]"
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="3" y="12" width="4" height="8" rx="1.5" opacity="0.65" />
        <rect x="10" y="7" width="4" height="13" rx="1.5" opacity="0.85" />
        <rect x="17" y="4" width="4" height="16" rx="1.5" />
      </svg>
    </div>
  );
};
