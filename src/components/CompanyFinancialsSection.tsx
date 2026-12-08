import React, { useEffect, useMemo, useState } from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import { CompanyFinancials } from "../services/marketData";

interface CompanyFinancialsSectionProps {
  financials: CompanyFinancials | null;
  loading: boolean;
  language: string;
}

function currencySymbol(currency: string): string {
  switch (currency.toUpperCase()) {
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    case "JPY":
      return "¥";
    case "CHF":
      return "CHF ";
    default:
      return `${currency} `;
  }
}

function formatCompactMoney(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

function formatAxisMoney(val: number): string {
  if (val === 0) return "0";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(1)}T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(0)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(0)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(0)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

function formatShortDate(iso: string | null, language: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(language === "nl" ? "nl-NL" : "en-US", {
    month: "short",
    day: "numeric",
  });
}

export const CompanyFinancialsSection: React.FC<
  CompanyFinancialsSectionProps
> = ({ financials, loading, language }) => {
  const [revMode, setRevMode] = useState<"quarterly" | "annual">("quarterly");
  const [hoveredEpsIdx, setHoveredEpsIdx] = useState<number | null>(null);
  const [hoveredFinIdx, setHoveredFinIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!financials) return;
    const hasQuarterlyEarnings = financials.financials_quarterly.some(
      (q) => q.earnings !== null
    );
    const hasYearlyEarnings = financials.financials_yearly.some(
      (y) => y.earnings !== null
    );
    if (!hasQuarterlyEarnings && hasYearlyEarnings) {
      setRevMode("annual");
    } else {
      setRevMode("quarterly");
    }
    setHoveredEpsIdx(null);
    setHoveredFinIdx(null);
  }, [financials]);

  const isNl = language === "nl";
  const cSym = currencySymbol(financials?.currency ?? "USD");

  const epsData = financials?.eps_quarterly ?? [];
  const finData = useMemo(() => {
    if (!financials) return [];
    return revMode === "quarterly"
      ? financials.financials_quarterly
      : financials.financials_yearly;
  }, [financials, revMode]);

  // Default active EPS index: latest reported quarter (with actual !== null), or last item
  const defaultEpsIdx = useMemo(() => {
    for (let i = epsData.length - 1; i >= 0; i--) {
      if (epsData[i].actual !== null) return i;
    }
    return Math.max(0, epsData.length - 1);
  }, [epsData]);

  const activeEpsIdx =
    hoveredEpsIdx !== null && hoveredEpsIdx < epsData.length
      ? hoveredEpsIdx
      : defaultEpsIdx;
  const activeEps = epsData[activeEpsIdx];

  const activeFinIdx =
    hoveredFinIdx !== null && hoveredFinIdx < finData.length
      ? hoveredFinIdx
      : Math.max(0, finData.length - 1);
  const activeFin = finData[activeFinIdx];

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 h-[340px] rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] animate-pulse" />
        <div className="lg:col-span-6 h-[340px] rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] animate-pulse" />
      </div>
    );
  }

  if (!financials || (epsData.length === 0 && finData.length === 0)) {
    return null;
  }

  // ---- EPS Chart geometry ----
  const epsW = 560;
  const epsH = 225;
  const epsPad = { top: 18, right: 20, bottom: 58, left: 48 };
  const epsPlotW = epsW - epsPad.left - epsPad.right;
  const epsPlotH = epsH - epsPad.top - epsPad.bottom;

  const epsValues: number[] = [];
  epsData.forEach((p) => {
    if (p.actual !== null) epsValues.push(p.actual);
    if (p.estimate !== null) epsValues.push(p.estimate);
  });
  const epsMinRaw = epsValues.length > 0 ? Math.min(...epsValues) : 0;
  const epsMaxRaw = epsValues.length > 0 ? Math.max(...epsValues) : 1;
  const epsSpan = Math.max(0.2, epsMaxRaw - epsMinRaw);
  const epsMin = epsMinRaw - epsSpan * 0.15;
  const epsMax = epsMaxRaw + epsSpan * 0.15;
  const epsToY = (v: number) =>
    epsPad.top + ((epsMax - v) / (epsMax - epsMin)) * epsPlotH;
  const epsTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (t) => epsMin + (epsMax - epsMin) * (1 - t)
  );

  // ---- Revenue vs Earnings Chart geometry ----
  const finW = 560;
  const finH = 225;
  const finPad = { top: 18, right: 48, bottom: 34, left: 46 };
  const finPlotW = finW - finPad.left - finPad.right;
  const finPlotH = finH - finPad.top - finPad.bottom;

  const maxMoney = Math.max(
    1,
    ...finData.map((d) => Math.max(d.revenue, d.earnings ?? 0, 0))
  );
  const minMoney = Math.min(0, ...finData.map((d) => d.earnings ?? 0));
  const moneySpan = Math.max(1, maxMoney - minMoney);
  const moneyToY = (v: number) =>
    finPad.top + ((maxMoney - v) / moneySpan) * finPlotH;
  const moneyTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (t) => minMoney + moneySpan * (1 - t)
  );

  const margins = finData
    .map((d) => d.profit_margin)
    .filter((m): m is number => m !== null && Number.isFinite(m));
  const mMinRaw = margins.length > 0 ? Math.min(...margins) : 0;
  const mMaxRaw = margins.length > 0 ? Math.max(...margins) : 50;
  const mSpan = Math.max(4, mMaxRaw - mMinRaw);
  const mMin = mMinRaw - mSpan * 0.18;
  const mMax = mMaxRaw + mSpan * 0.18;
  const marginToY = (m: number) =>
    finPad.top + ((mMax - m) / (mMax - mMin)) * finPlotH;
  const marginTicks = [0.15, 0.45, 0.75].map((t) => mMin + (mMax - mMin) * (1 - t));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Card: Earnings Per Share */}
      {epsData.length > 0 && (
        <div className="lg:col-span-6 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--oc-accent)]" />
              <h2 className="text-sm font-semibold">
                {isNl ? "Winst per aandeel (EPS)" : "Earnings Per Share"}
              </h2>
            </div>
            <span className="px-3 py-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] font-medium text-[var(--oc-muted)]">
              {isNl ? "Kwartaal" : "Quarterly"}
            </span>
          </div>

          {/* Active summary header */}
          {activeEps && (
            <div className="flex items-center gap-4 flex-wrap text-xs">
              <span className="font-semibold text-[var(--oc-text)]">
                {activeEps.label}
              </span>
              <span className="flex items-center gap-1.5 text-[var(--oc-muted)]">
                <span className="w-2.5 h-2.5 rounded-full border-2 border-[var(--oc-muted)] inline-block" />
                <span>{isNl ? "Verwacht" : "Estimate"}</span>
                <span className="font-mono font-semibold text-[var(--oc-text)]">
                  {activeEps.estimate !== null
                    ? `${cSym}${activeEps.estimate.toFixed(2)}`
                    : "—"}
                </span>
              </span>
              {activeEps.actual !== null && (
                <span className="flex items-center gap-1.5 text-[var(--oc-muted)]">
                  <span
                    className={`w-2.5 h-2.5 rounded-full inline-block ${
                      activeEps.estimate === null ||
                      activeEps.actual >= activeEps.estimate
                        ? "bg-[#089981]"
                        : "bg-[#f23645]"
                    }`}
                  />
                  <span>{isNl ? "Werkelijk" : "Actual"}</span>
                  <span
                    className={`font-mono font-semibold ${
                      activeEps.estimate === null ||
                      activeEps.actual >= activeEps.estimate
                        ? "text-[#089981]"
                        : "text-[#f23645]"
                    }`}
                  >
                    {`${cSym}${activeEps.actual.toFixed(2)}`}
                  </span>
                </span>
              )}
              {activeEps.next_date && activeEps.actual === null && (
                <span className="text-[var(--oc-muted)] font-mono">
                  {isNl ? "Verwachte datum:" : "Report date:"}{" "}
                  {formatShortDate(activeEps.next_date, language)}
                </span>
              )}
            </div>
          )}

          {/* SVG EPS Chart */}
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${epsW} ${epsH}`}
              className="w-full h-auto select-none"
              onMouseLeave={() => setHoveredEpsIdx(null)}
            >
              {/* Horizontal Grid + Y Ticks */}
              {epsTicks.map((tick, idx) => {
                const y = epsToY(tick);
                return (
                  <g key={idx}>
                    <line
                      x1={epsPad.left}
                      x2={epsW - epsPad.right}
                      y1={y}
                      y2={y}
                      stroke="var(--oc-border)"
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    <text
                      x={epsPad.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="var(--oc-muted)"
                      fontSize="10.5"
                      fontFamily="monospace"
                    >
                      {tick.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Baseline */}
              <line
                x1={epsPad.left}
                x2={epsW - epsPad.right}
                y1={epsPad.top + epsPlotH}
                y2={epsPad.top + epsPlotH}
                stroke="var(--oc-border)"
                strokeWidth={1}
              />

              {/* Active Estimate Reference Line */}
              {activeEps?.estimate !== null && activeEps?.estimate !== undefined && (
                <line
                  x1={epsPad.left}
                  x2={epsW - epsPad.right}
                  y1={epsToY(activeEps.estimate)}
                  y2={epsToY(activeEps.estimate)}
                  stroke="var(--oc-muted)"
                  strokeDasharray="3 3"
                  strokeOpacity={0.55}
                  strokeWidth={1}
                />
              )}

              {/* Data Columns */}
              {epsData.map((pt, i) => {
                const colW = epsPlotW / epsData.length;
                const cx = epsPad.left + colW * (i + 0.5);
                const isActive = i === activeEpsIdx;
                const beat =
                  pt.actual !== null &&
                  pt.estimate !== null &&
                  pt.actual >= pt.estimate;
                const diffVal =
                  pt.difference ??
                  (pt.actual !== null && pt.estimate !== null
                    ? pt.actual - pt.estimate
                    : null);
                const statusColor =
                  pt.actual === null
                    ? "var(--oc-muted)"
                    : beat
                    ? "#089981"
                    : "#f23645";

                return (
                  <g
                    key={pt.label}
                    onMouseEnter={() => setHoveredEpsIdx(i)}
                    className="cursor-pointer"
                  >
                    {/* Vertical guide on active column */}
                    {isActive && (
                      <line
                        x1={cx}
                        x2={cx}
                        y1={epsPad.top}
                        y2={epsPad.top + epsPlotH}
                        stroke="var(--oc-muted)"
                        strokeDasharray="3 3"
                        strokeOpacity={0.45}
                        strokeWidth={1}
                      />
                    )}

                    {/* Estimate hollow dot */}
                    {pt.estimate !== null && (
                      <circle
                        cx={cx}
                        cy={epsToY(pt.estimate)}
                        r={isActive ? 6.5 : 5.5}
                        fill="var(--oc-surface)"
                        stroke="var(--oc-muted)"
                        strokeWidth={2}
                      />
                    )}

                    {/* Actual solid dot */}
                    {pt.actual !== null && (
                      <circle
                        cx={cx}
                        cy={epsToY(pt.actual)}
                        r={isActive ? 6.5 : 5.5}
                        fill={statusColor}
                      />
                    )}

                    {/* X-axis label */}
                    <text
                      x={cx}
                      y={epsPad.top + epsPlotH + 16}
                      textAnchor="middle"
                      fill={isActive ? "var(--oc-text)" : "var(--oc-muted)"}
                      fontSize="10.5"
                      fontWeight={isActive ? "600" : "400"}
                    >
                      {pt.label}
                    </text>

                    {/* Beat / Miss or Next Date */}
                    {pt.actual !== null ? (
                      <>
                        <text
                          x={cx}
                          y={epsPad.top + epsPlotH + 31}
                          textAnchor="middle"
                          fill={statusColor}
                          fontSize="10"
                          fontWeight="600"
                        >
                          {beat ? "Beat" : "Miss"}
                        </text>
                        {diffVal !== null && (
                          <text
                            x={cx}
                            y={epsPad.top + epsPlotH + 44}
                            textAnchor="middle"
                            fill={statusColor}
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            {`${diffVal >= 0 ? "+" : "-"}${cSym}${Math.abs(
                              diffVal
                            ).toFixed(2)}`}
                          </text>
                        )}
                      </>
                    ) : (
                      <>
                        <text
                          x={cx}
                          y={epsPad.top + epsPlotH + 31}
                          textAnchor="middle"
                          fill="var(--oc-muted)"
                          fontSize="10"
                        >
                          —
                        </text>
                        {pt.next_date && (
                          <text
                            x={cx}
                            y={epsPad.top + epsPlotH + 44}
                            textAnchor="middle"
                            fill="var(--oc-text)"
                            fontSize="10"
                            fontWeight="600"
                          >
                            {formatShortDate(pt.next_date, language)}
                          </text>
                        )}
                      </>
                    )}

                    {/* Invisible hover hit area */}
                    <rect
                      x={epsPad.left + colW * i}
                      y={epsPad.top}
                      width={colW}
                      height={epsPlotH + epsPad.bottom}
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Right Card: Revenue vs Earnings */}
      {(financials.financials_quarterly.length > 0 ||
        financials.financials_yearly.length > 0) && (
        <div className="lg:col-span-6 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--oc-accent)]" />
              <h2 className="text-sm font-semibold">
                {isNl ? "Omzet vs. Winst" : "Revenue vs. Earnings"}
              </h2>
            </div>

            <div className="flex items-center gap-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] p-1">
              <button
                type="button"
                onClick={() => {
                  setRevMode("annual");
                  setHoveredFinIdx(null);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-medium transition ${
                  revMode === "annual"
                    ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)]"
                    : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                }`}
              >
                {isNl ? "Jaarlijks" : "Annual"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRevMode("quarterly");
                  setHoveredFinIdx(null);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-medium transition ${
                  revMode === "quarterly"
                    ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)]"
                    : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                }`}
              >
                {isNl ? "Kwartaal" : "Quarterly"}
              </button>
            </div>
          </div>

          {/* Active summary header */}
          {activeFin && (
            <div className="flex items-center gap-4 flex-wrap text-xs">
              <span className="font-semibold text-[var(--oc-text)]">
                {activeFin.label}
              </span>
              <span className="flex items-center gap-1.5 text-[var(--oc-muted)]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[var(--oc-accent)] inline-block" />
                <span>{isNl ? "Omzet" : "Revenue"}</span>
                <span className="font-mono font-semibold text-[var(--oc-text)]">
                  {formatCompactMoney(activeFin.revenue)}
                </span>
              </span>
              <span className="flex items-center gap-1.5 text-[var(--oc-muted)]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f5b82e] inline-block" />
                <span>{isNl ? "Winst" : "Earnings"}</span>
                <span className="font-mono font-semibold text-[var(--oc-text)]">
                  {activeFin.earnings !== null
                    ? formatCompactMoney(activeFin.earnings)
                    : "—"}
                </span>
              </span>
              {activeFin.profit_margin !== null ? (
                <span className="flex items-center gap-1.5 text-[var(--oc-muted)]">
                  <span className="w-3 h-0.5 bg-[#089981] inline-block rounded-full" />
                  <span>{isNl ? "Winstmarge" : "Profit Margin"}</span>
                  <span className="font-mono font-semibold text-[#089981]">
                    {activeFin.profit_margin.toFixed(2)}%
                  </span>
                </span>
              ) : (
                <span className="text-[11px] text-[var(--oc-muted)]">
                  ({isNl ? "Winst nog niet gerapporteerd" : "Earnings not reported"})
                </span>
              )}
            </div>
          )}

          {/* SVG Revenue vs Earnings + Margin Chart */}
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${finW} ${finH}`}
              className="w-full h-auto select-none"
              onMouseLeave={() => setHoveredFinIdx(null)}
            >
              {/* Horizontal Grid + Left Y Ticks */}
              {moneyTicks.map((tick, idx) => {
                const y = moneyToY(tick);
                return (
                  <g key={idx}>
                    <line
                      x1={finPad.left}
                      x2={finW - finPad.right}
                      y1={y}
                      y2={y}
                      stroke="var(--oc-border)"
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    <text
                      x={finPad.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="var(--oc-muted)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {formatAxisMoney(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Right Y Ticks (Profit Margin %) */}
              {margins.length > 0 &&
                marginTicks.map((m, idx) => {
                  const y = marginToY(m);
                  return (
                    <text
                      key={idx}
                      x={finW - finPad.right + 8}
                      y={y + 3.5}
                      textAnchor="start"
                      fill="var(--oc-muted)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {m.toFixed(1)}%
                    </text>
                  );
                })}

              {/* Baseline */}
              <line
                x1={finPad.left}
                x2={finW - finPad.right}
                y1={finPad.top + finPlotH}
                y2={finPad.top + finPlotH}
                stroke="var(--oc-border)"
                strokeWidth={1}
              />

              {/* Grouped Bars */}
              {finData.map((pt, i) => {
                const colW = finPlotW / finData.length;
                const cx = finPad.left + colW * (i + 0.5);
                const barW = Math.min(26, Math.max(12, colW * 0.28));
                const gap = 4;
                const isActive = i === activeFinIdx;
                const dimmed = hoveredFinIdx !== null && !isActive;

                const zeroY = moneyToY(0);
                const revY = moneyToY(Math.max(0, pt.revenue));
                const revH = Math.max(2, zeroY - revY);

                const earnVal = pt.earnings;
                const earnPos = (earnVal ?? 0) >= 0;
                const earnY = earnVal !== null ? (earnPos ? moneyToY(earnVal) : zeroY) : zeroY;
                const earnH =
                  earnVal !== null
                    ? Math.max(
                        2,
                        earnPos ? zeroY - earnY : moneyToY(earnVal) - zeroY
                      )
                    : 0;

                return (
                  <g
                    key={pt.label}
                    onMouseEnter={() => setHoveredFinIdx(i)}
                    className="cursor-pointer"
                  >
                    {/* Revenue Bar */}
                    <rect
                      x={cx - barW - gap / 2}
                      y={revY}
                      width={barW}
                      height={revH}
                      rx={4}
                      fill="var(--oc-accent)"
                      fillOpacity={dimmed ? 0.38 : 0.92}
                      className="transition-opacity duration-150"
                    />
                    {/* Earnings Bar (only if reported) */}
                    {earnVal !== null && (
                      <rect
                        x={cx + gap / 2}
                        y={earnY}
                        width={barW}
                        height={earnH}
                        rx={4}
                        fill={earnPos ? "#f5b82e" : "#f23645"}
                        fillOpacity={dimmed ? 0.38 : 0.92}
                        className="transition-opacity duration-150"
                      />
                    )}
                    {/* X-axis label */}
                    <text
                      x={cx}
                      y={finPad.top + finPlotH + 18}
                      textAnchor="middle"
                      fill={isActive ? "var(--oc-text)" : "var(--oc-muted)"}
                      fontSize="10.5"
                      fontWeight={isActive ? "600" : "400"}
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}

              {/* Profit Margin Polyline */}
              {finData.length > 1 && margins.length > 0 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#089981"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={finData
                      .map((pt, i) => {
                        if (pt.profit_margin === null) return null;
                        const colW = finPlotW / finData.length;
                        const cx = finPad.left + colW * (i + 0.5);
                        return `${cx},${marginToY(pt.profit_margin)}`;
                      })
                      .filter(Boolean)
                      .join(" ")}
                  />
                  {finData.map((pt, i) => {
                    if (pt.profit_margin === null) return null;
                    const colW = finPlotW / finData.length;
                    const cx = finPad.left + colW * (i + 0.5);
                    const cy = marginToY(pt.profit_margin);
                    const isActive = i === activeFinIdx;
                    return (
                      <circle
                        key={`m-${pt.label}`}
                        cx={cx}
                        cy={cy}
                        r={isActive ? 4.5 : 3}
                        fill="#089981"
                        stroke="var(--oc-surface)"
                        strokeWidth={1.5}
                      />
                    );
                  })}
                </>
              )}

              {/* Hover Hit Columns (top layer) */}
              {finData.map((pt, i) => {
                const colW = finPlotW / finData.length;
                return (
                  <rect
                    key={`hit-${pt.label}`}
                    x={finPad.left + colW * i}
                    y={finPad.top}
                    width={colW}
                    height={finPlotH + finPad.bottom}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredFinIdx(i)}
                  />
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
