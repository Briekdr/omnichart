import React from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Building,
  Target,
  UserCheck,
  Users,
} from "lucide-react";
import { CompanyInsights } from "../services/marketData";

function fmtCompact(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

export const CompanyValuationSection: React.FC<{
  insights: CompanyInsights | null;
  loading: boolean;
  currentPrice: number;
  language: string;
}> = ({ insights, loading, currentPrice, language }) => {
  const isNl = language === "nl";

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 h-56 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] animate-pulse" />
        <div className="lg:col-span-6 h-56 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] animate-pulse" />
      </div>
    );
  }

  if (!insights) return null;

  const hasValuation =
    insights.market_cap !== null ||
    insights.trailing_pe !== null ||
    insights.forward_pe !== null ||
    insights.dividend_yield !== null;

  const hasTargets =
    insights.target_low !== null &&
    insights.target_high !== null &&
    insights.target_high > insights.target_low;

  const totalAnalysts =
    insights.strong_buy +
    insights.buy +
    insights.hold +
    insights.sell +
    insights.strong_sell;

  if (!hasValuation && !hasTargets && totalAnalysts === 0) return null;

  const buyTotal = insights.strong_buy + insights.buy;
  const sellTotal = insights.sell + insights.strong_sell;

  // Target bar positioning
  let curPct: number | null = null;
  let meanPct: number | null = null;
  let upsidePct: number | null = null;

  if (hasTargets && insights.target_low !== null && insights.target_high !== null) {
    const low = insights.target_low;
    const high = insights.target_high;
    const minScale = Math.min(low, currentPrice > 0 ? currentPrice : low);
    const maxScale = Math.max(high, currentPrice > 0 ? currentPrice : high);
    const span = Math.max(0.01, maxScale - minScale);

    if (currentPrice > 0) {
      curPct = Math.max(2, Math.min(98, ((currentPrice - minScale) / span) * 100));
    }
    if (insights.target_mean !== null) {
      meanPct = Math.max(
        2,
        Math.min(98, ((insights.target_mean - minScale) / span) * 100)
      );
      if (currentPrice > 0) {
        upsidePct = ((insights.target_mean - currentPrice) / currentPrice) * 100;
      }
    }
  }

  const recLabel = (k: string) => {
    switch (k.toLowerCase()) {
      case "strong_buy":
        return isNl ? "Sterk Kopen" : "Strong Buy";
      case "buy":
        return isNl ? "Kopen" : "Buy";
      case "hold":
        return isNl ? "Houden" : "Hold";
      case "sell":
      case "underperform":
        return isNl ? "Verkopen" : "Sell";
      default:
        return k ? k.toUpperCase() : "—";
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Key Valuation Ratios */}
      <div className="lg:col-span-5 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Building className="w-4 h-4 text-[var(--oc-accent)]" />
          <h2 className="text-sm font-semibold">
            {isNl ? "Waardering & Kernratio's" : "Valuation & Key Ratios"}
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
            <div className="text-[11px] text-[var(--oc-muted)]">
              {isNl ? "Marktkapitalisatie" : "Market Cap"}
            </div>
            <div className="text-base font-mono font-semibold mt-1">
              {fmtCompact(insights.market_cap)}{" "}
              {insights.market_cap ? (
                <span className="text-[11px] text-[var(--oc-muted)]">
                  {insights.currency}
                </span>
              ) : null}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
            <div className="text-[11px] text-[var(--oc-muted)]">
              {isNl ? "K/W (Trailing P/E)" : "Trailing P/E"}
            </div>
            <div className="text-base font-mono font-semibold mt-1">
              {insights.trailing_pe !== null
                ? `${insights.trailing_pe.toFixed(2)}x`
                : "—"}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
            <div className="text-[11px] text-[var(--oc-muted)]">
              {isNl ? "Verwachte K/W (Fwd)" : "Forward P/E"}
            </div>
            <div className="text-base font-mono font-semibold mt-1">
              {insights.forward_pe !== null
                ? `${insights.forward_pe.toFixed(2)}x`
                : "—"}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]">
            <div className="text-[11px] text-[var(--oc-muted)]">
              {isNl ? "Dividendrendement" : "Dividend Yield"}
            </div>
            <div className="text-base font-mono font-semibold mt-1">
              {insights.dividend_yield !== null
                ? `${insights.dividend_yield.toFixed(2)}%`
                : "—"}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Analyst Price Targets & Buy/Hold/Sell Consensus */}
      <div className="lg:col-span-7 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[var(--oc-accent)]" />
            <h2 className="text-sm font-semibold">
              {isNl
                ? "Analisten-koersdoelen & Advies"
                : "Analyst Price Targets & Consensus"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {insights.analyst_count ? (
              <span className="text-xs text-[var(--oc-muted)]">
                {insights.analyst_count}{" "}
                {isNl ? "analisten" : "analysts"}
              </span>
            ) : null}
            {insights.recommendation_key && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  insights.recommendation_key.includes("buy")
                    ? "bg-[#089981]/15 text-[#089981]"
                    : insights.recommendation_key.includes("sell")
                    ? "bg-[#f23645]/15 text-[#f23645]"
                    : "bg-[#eab308]/15 text-[#eab308]"
                }`}
              >
                {recLabel(insights.recommendation_key)}
              </span>
            )}
          </div>
        </div>

        {/* Target Range Visual Bar */}
        {hasTargets && (
          <div className="p-4 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {currentPrice > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)]">
                    <span className="w-2.5 h-2.5 rounded-full bg-white border-2 border-[#089981] shrink-0" />
                    <span className="text-[var(--oc-muted)]">
                      {isNl ? "Nu:" : "Now:"}
                    </span>
                    <span className="font-mono font-bold text-[var(--oc-text)]">
                      {currentPrice.toFixed(2)} {insights.currency}
                    </span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--oc-accent)] shrink-0" />
                  <span className="text-[var(--oc-muted)]">
                    {isNl ? "Gem. doel:" : "Mean target:"}
                  </span>
                  <span className="font-mono font-bold text-[var(--oc-text)]">
                    {insights.target_mean?.toFixed(2)} {insights.currency}
                  </span>
                </span>
              </div>
              {upsidePct !== null && (
                <span
                  className={`font-mono font-semibold ${
                    upsidePct >= 0 ? "text-[#089981]" : "text-[#f23645]"
                  }`}
                >
                  {upsidePct >= 0 ? "+" : ""}
                  {upsidePct.toFixed(1)}%{" "}
                  {isNl ? "potentieel" : "upside"}
                </span>
              )}
            </div>

            <div className="relative h-3 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)]">
              {/* Mean Target Dot */}
              {meanPct !== null && (
                <div
                  style={{ left: `${meanPct}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[var(--oc-accent)] border-2 border-[var(--oc-bg)]"
                  title={`${isNl ? "Gemiddeld doel" : "Mean target"}: ${insights.target_mean?.toFixed(2)}`}
                />
              )}
              {/* Current Price Pin */}
              {curPct !== null && (
                <div
                  style={{ left: `${curPct}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#089981] shadow"
                  title={`${isNl ? "Nu" : "Now"}: ${currentPrice.toFixed(2)}`}
                />
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--oc-muted)]">
              <span>
                {isNl ? "Laag" : "Low"}: {insights.target_low?.toFixed(2)}
              </span>
              <span>
                {isNl ? "Hoog" : "High"}: {insights.target_high?.toFixed(2)}
              </span>
            </div>
          </div>
        )}

        {/* Buy / Hold / Sell Stacked Bar */}
        {totalAnalysts > 0 && (
          <div className="space-y-2">
            <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-[var(--oc-bg)]">
              {buyTotal > 0 && (
                <div
                  style={{ width: `${(buyTotal / totalAnalysts) * 100}%` }}
                  className="bg-[#089981]"
                />
              )}
              {insights.hold > 0 && (
                <div
                  style={{ width: `${(insights.hold / totalAnalysts) * 100}%` }}
                  className="bg-[#eab308]"
                />
              )}
              {sellTotal > 0 && (
                <div
                  style={{ width: `${(sellTotal / totalAnalysts) * 100}%` }}
                  className="bg-[#f23645]"
                />
              )}
            </div>

            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#089981]">
                {isNl ? "Kopen" : "Buy"}: {buyTotal} (
                {((buyTotal / totalAnalysts) * 100).toFixed(0)}%)
              </span>
              <span className="text-[#eab308]">
                {isNl ? "Houden" : "Hold"}: {insights.hold} (
                {((insights.hold / totalAnalysts) * 100).toFixed(0)}%)
              </span>
              <span className="text-[#f23645]">
                {isNl ? "Verkopen" : "Sell"}: {sellTotal} (
                {((sellTotal / totalAnalysts) * 100).toFixed(0)}%)
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const CompanyInsidersSection: React.FC<{
  insights: CompanyInsights | null;
  loading: boolean;
  language: string;
}> = ({ insights, loading, language }) => {
  const isNl = language === "nl";

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 h-64 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] animate-pulse" />
        <div className="lg:col-span-6 h-64 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] animate-pulse" />
      </div>
    );
  }

  if (
    !insights ||
    (insights.institutions.length === 0 && insights.insiders.length === 0)
  ) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Major Institutional Holders */}
      <div className="lg:col-span-6 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--oc-accent)]" />
          <h2 className="text-sm font-semibold">
            {isNl ? "Grootste Aandeelhouders" : "Major Institutional Holders"}
          </h2>
        </div>

        {insights.institutions.length === 0 ? (
          <div className="py-6 text-sm text-[var(--oc-muted)] text-center">
            {isNl
              ? "Geen institutionele data beschikbaar."
              : "No institutional holder data available."}
          </div>
        ) : (
          <div className="space-y-2.5">
            {insights.institutions.map((inst) => (
              <div
                key={inst.organization}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">
                    {inst.organization}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--oc-muted)] mt-0.5">
                    {inst.value !== null
                      ? `${fmtCompact(inst.value)} ${insights.currency}`
                      : ""}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-mono font-semibold">
                    {inst.pct_held.toFixed(2)}%
                  </div>
                  {inst.pct_change !== null && (
                    <div
                      className={`text-[11px] font-mono ${
                        inst.pct_change >= 0 ? "text-[#089981]" : "text-[#f23645]"
                      }`}
                    >
                      {inst.pct_change >= 0 ? "+" : ""}
                      {inst.pct_change.toFixed(2)}%
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Insider Trading */}
      <div className="lg:col-span-6 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[var(--oc-accent)]" />
          <h2 className="text-sm font-semibold">
            {isNl
              ? "Insider Trading (Bestuur & Directie)"
              : "Recent Insider Transactions"}
          </h2>
        </div>

        {insights.insiders.length === 0 ? (
          <div className="py-6 text-sm text-[var(--oc-muted)] text-center">
            {isNl
              ? "Geen recente insider-transacties gevonden."
              : "No recent insider transactions found."}
          </div>
        ) : (
          <div className="space-y-2.5">
            {insights.insiders.map((tx, idx) => (
              <div
                key={`${tx.name}-${tx.date}-${idx}`}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--oc-bg)] border border-[var(--oc-border)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">
                      {tx.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                        tx.is_buy
                          ? "bg-[#089981]/15 text-[#089981]"
                          : "bg-[#f23645]/15 text-[#f23645]"
                      }`}
                    >
                      {tx.is_buy ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : (
                        <ArrowDownRight className="w-3 h-3" />
                      )}
                      {tx.is_buy
                        ? isNl
                          ? "Koop"
                          : "Buy"
                        : isNl
                        ? "Verkoop"
                        : "Sale"}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--oc-muted)] mt-0.5 truncate">
                    {tx.relation}
                    {tx.date ? ` • ${tx.date}` : ""}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-mono font-semibold">
                    {tx.value !== null
                      ? `${fmtCompact(tx.value)} ${insights.currency}`
                      : tx.shares !== null
                      ? `${fmtCompact(tx.shares)} shr`
                      : "—"}
                  </div>
                  {tx.shares !== null && tx.value !== null && (
                    <div className="text-[11px] font-mono text-[var(--oc-muted)]">
                      {fmtCompact(tx.shares)} {isNl ? "aand." : "shr"}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
