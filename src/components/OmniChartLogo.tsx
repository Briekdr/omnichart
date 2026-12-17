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

export const OmniAILogo: React.FC<OmniChartLogoProps> = ({
  size = 40,
  className = "",
}) => {
  const radius = size >= 32 ? "rounded-2xl" : "rounded-lg";
  return (
    <div
      style={{
        width: size,
        height: size,
        background: "linear-gradient(135deg, #1d4ed8 0%, #2962ff 52%, #089981 100%)",
      }}
      className={`${radius} text-white flex items-center justify-center shrink-0 shadow-md ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="w-[58%] h-[58%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx="12"
          cy="12"
          r="8.25"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeOpacity="0.45"
        />
        <path
          d="M12 4.5C13.6 8.8 15.2 10.4 19.5 12C15.2 13.6 13.6 15.2 12 19.5C10.4 15.2 8.8 13.6 4.5 12C8.8 10.4 10.4 8.8 12 4.5Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
};
