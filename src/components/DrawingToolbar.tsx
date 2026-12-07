import React from "react";
import {
  Crosshair,
  Minus,
  Percent,
  Ruler,
  Slash,
  Trash2,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import { DrawingTool } from "../types/market";
import { TRANSLATIONS } from "../utils/i18n";

interface Props {
  width: number;
}

export const DrawingToolbar: React.FC<Props> = ({ width }) => {
  const {
    language,
    activeDrawingTool,
    setActiveDrawingTool,
    clearDrawingsOnActivePane,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const showLabels = width >= 104;

  const tools: Array<{
    id: DrawingTool;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
  }> = [
    { id: "cursor", label: t.toolCursor, shortLabel: t.toolShortCursor, icon: <Crosshair className="w-4 h-4 shrink-0" /> },
    { id: "trendline", label: t.toolTrendline, shortLabel: t.toolShortTrend, icon: <Slash className="w-4 h-4 shrink-0" /> },
    { id: "hline", label: t.toolHline, shortLabel: t.toolShortHline, icon: <Minus className="w-4 h-4 shrink-0" /> },
    { id: "fib", label: t.toolFib, shortLabel: t.toolShortFib, icon: <Percent className="w-4 h-4 shrink-0" /> },
    { id: "measure", label: t.toolMeasure, shortLabel: t.toolShortMeasure, icon: <Ruler className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <aside
      style={{ width }}
      className="rounded-2xl bg-[var(--oc-surface)] border border-[var(--oc-border)] flex flex-col items-stretch py-2.5 px-1.5 gap-1.5 shrink-0 z-20 overflow-hidden"
    >
      {tools.map((tool) => {
        const active = activeDrawingTool === tool.id;
        return (
          <button
            key={tool.id}
            title={tool.label}
            onClick={() => setActiveDrawingTool(tool.id)}
            className={`h-9 rounded-xl flex items-center transition ${
              showLabels ? "justify-start px-2.5 gap-2.5" : "justify-center"
            } ${
              active
                ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] shadow-sm"
                : "text-[var(--oc-muted)] hover:text-[var(--oc-text)] hover:bg-[var(--oc-elevated)]"
            }`}
          >
            {tool.icon}
            {showLabels && (
              <span className="text-xs font-medium truncate">
                {tool.shortLabel}
              </span>
            )}
          </button>
        );
      })}

      <div className="mx-1 border-t border-[var(--oc-border)] my-0.5" />

      <button
        title={t.toolClear}
        onClick={clearDrawingsOnActivePane}
        className={`h-9 rounded-xl flex items-center text-[var(--oc-muted)] hover:text-[#f23645] hover:bg-[var(--oc-elevated)] transition ${
          showLabels ? "justify-start px-2.5 gap-2.5" : "justify-center"
        }`}
      >
        <Trash2 className="w-4 h-4 shrink-0" />
        {showLabels && (
          <span className="text-xs font-medium truncate">
            {t.toolShortClear}
          </span>
        )}
      </button>
    </aside>
  );
};
