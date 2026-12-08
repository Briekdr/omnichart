import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Briefcase,
  CandlestickChart,
  Globe,
  Home,
  List,
  Radar,
  Search,
  Settings,
  Sparkles,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import { searchSymbols, SymbolSearchResult } from "../services/marketData";

interface QuickCountry {
  isoNumeric: string;
  name: string;
  indexName: string;
  indexSymbol: string;
  keywords: string;
}

const QUICK_COUNTRIES: QuickCountry[] = [
  { isoNumeric: "056", name: "België", indexName: "BEL 20", indexSymbol: "^BFX", keywords: "belgie belgium brussel" },
  { isoNumeric: "528", name: "Nederland", indexName: "AEX", indexSymbol: "^AEX", keywords: "nederland netherlands holland amsterdam" },
  { isoNumeric: "840", name: "Verenigde Staten", indexName: "S&P 500", indexSymbol: "^GSPC", keywords: "usa verenigde staten amerika united states" },
  { isoNumeric: "276", name: "Duitsland", indexName: "DAX", indexSymbol: "^GDAXI", keywords: "duitsland germany frankfurt" },
  { isoNumeric: "250", name: "Frankrijk", indexName: "CAC 40", indexSymbol: "^FCHI", keywords: "frankrijk france parijs paris" },
  { isoNumeric: "826", name: "Verenigd Koninkrijk", indexName: "FTSE 100", indexSymbol: "^FTSE", keywords: "vk uk engeland britain london" },
  { isoNumeric: "756", name: "Zwitserland", indexName: "SMI", indexSymbol: "^SSMI", keywords: "zwitserland switzerland zurich" },
  { isoNumeric: "392", name: "Japan", indexName: "Nikkei 225", indexSymbol: "^N225", keywords: "japan tokyo" },
  { isoNumeric: "156", name: "China", indexName: "SSE Composite", indexSymbol: "000001.SS", keywords: "china shanghai beijing" },
  { isoNumeric: "724", name: "Spanje", indexName: "IBEX 35", indexSymbol: "^IBEX", keywords: "spanje spain madrid" },
  { isoNumeric: "380", name: "Italië", indexName: "FTSE MIB", indexSymbol: "FTSEMIB.MI", keywords: "italie italy milan" },
  { isoNumeric: "124", name: "Canada", indexName: "S&P/TSX", indexSymbol: "^GSPTSE", keywords: "canada toronto" },
];

type PaletteItem =
  | { kind: "symbol"; data: SymbolSearchResult }
  | { kind: "country"; data: QuickCountry }
  | {
      kind: "nav";
      id: string;
      label: string;
      sub: string;
      icon: React.ReactNode;
      action: () => void;
    };

export const CommandPalette: React.FC = () => {
  const {
    language,
    setActiveView,
    openCompanyDashboard,
    openCountryDashboard,
    openPortfolio,
    openWatchlist,
    openWorldMap,
    openCompare,
    openRadar,
    openOmniAI,
    openSettings,
  } = useTerminalStore();

  const isNl = language === "nl";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SymbolSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const res = await searchSymbols(q).catch(() => []);
      if (active) {
        setResults(res.slice(0, 6));
        setSearching(false);
        setSelectedIdx(0);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const navItems: PaletteItem[] = useMemo(
    () => [
      {
        kind: "nav",
        id: "home",
        label: isNl ? "Startscherm" : "Home",
        sub: isNl ? "Terug naar overzicht" : "Back to home",
        icon: <Home className="w-4 h-4" />,
        action: () => setActiveView("home"),
      },
      {
        kind: "nav",
        id: "terminal",
        label: "Pro Terminal",
        sub: isNl ? "Grafieken & indicatoren" : "Charts & indicators",
        icon: <CandlestickChart className="w-4 h-4" />,
        action: () => setActiveView("terminal"),
      },
      {
        kind: "nav",
        id: "omni-ai",
        label: "Omni AI",
        sub: isNl ? "Eigen financiële AI-assistent" : "Custom financial AI assistant",
        icon: <Sparkles className="w-4 h-4 text-[var(--oc-accent)]" />,
        action: () => openOmniAI(),
      },
      {
        kind: "nav",
        id: "portfolio",
        label: "Portfolio",
        sub: isNl ? "Posities, rendement & verdeling" : "Holdings & P&L",
        icon: <Briefcase className="w-4 h-4" />,
        action: () => openPortfolio(),
      },
      {
        kind: "nav",
        id: "watchlist",
        label: "Watchlist",
        sub: isNl ? "Mappen & gevolgde aandelen" : "Folders & tracked symbols",
        icon: <List className="w-4 h-4" />,
        action: () => openWatchlist(),
      },
      {
        kind: "nav",
        id: "worldmap",
        label: isNl ? "Wereldkaart" : "World Map",
        sub: isNl ? "Landendashboards & indexen" : "Country dashboards & indices",
        icon: <Globe className="w-4 h-4" />,
        action: () => openWorldMap(),
      },
      {
        kind: "nav",
        id: "compare",
        label: isNl ? "Side-by-Side Vergelijken" : "Side-by-Side Compare",
        sub: isNl
          ? "2-4 aandelen of indexen naast elkaar"
          : "Compare 2-4 stocks or indices",
        icon: <ArrowLeftRight className="w-4 h-4 text-[var(--oc-accent)]" />,
        action: () => openCompare(),
      },
      {
        kind: "nav",
        id: "radar",
        label: isNl ? "Marktradar & Screener" : "Market Radar & Screener",
        sub: isNl
          ? "Stijgers, dalers, sector-heatmap & live filters"
          : "Movers, sector heatmap & live screener",
        icon: <Radar className="w-4 h-4 text-[#f59e0b]" />,
        action: () => openRadar(),
      },
      {
        kind: "nav",
        id: "settings",
        label: isNl ? "Instellingen" : "Settings",
        sub: isNl ? "Thema, taal & updates" : "Theme, language & updates",
        icon: <Settings className="w-4 h-4" />,
        action: () => openSettings(),
      },
    ],
    [isNl, setActiveView, openPortfolio, openWatchlist, openWorldMap, openCompare, openRadar, openSettings]
  );

  const items: PaletteItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    for (const r of results) {
      list.push({ kind: "symbol", data: r });
    }

    const matchingCountries = q
      ? QUICK_COUNTRIES.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.indexName.toLowerCase().includes(q) ||
            c.keywords.includes(q)
        )
      : QUICK_COUNTRIES.slice(0, 3);
    for (const c of matchingCountries.slice(0, 4)) {
      list.push({ kind: "country", data: c });
    }

    const matchingNav = q
      ? navItems.filter(
          (n) =>
            n.kind === "nav" &&
            (n.label.toLowerCase().includes(q) ||
              n.sub.toLowerCase().includes(q))
        )
      : navItems;
    list.push(...matchingNav);

    return list;
  }, [query, results, navItems]);

  const executeItem = (item: PaletteItem) => {
    setOpen(false);
    if (item.kind === "symbol") {
      openCompanyDashboard(item.data.symbol, item.data.name);
    } else if (item.kind === "country") {
      openCountryDashboard({
        isoNumeric: item.data.isoNumeric,
        name: item.data.name,
        indexName: item.data.indexName,
        indexSymbol: item.data.indexSymbol,
      });
    } else {
      item.action();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[14vh] px-4"
      onClick={() => setOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[var(--oc-surface)]/95 backdrop-blur-2xl border border-[var(--oc-border)] rounded-3xl shadow-[0_28px_80px_rgba(0,0,0,0.65)] overflow-hidden"
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--oc-border)]">
          <Search className="w-5 h-5 text-[var(--oc-accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && items[selectedIdx]) {
                e.preventDefault();
                executeItem(items[selectedIdx]);
              }
            }}
            placeholder={
              isNl
                ? "Zoek bedrijf, ticker, land of pagina... (Ctrl+K)"
                : "Search company, ticker, country or screen... (Ctrl+K)"
            }
            className="flex-1 bg-transparent text-base text-[var(--oc-text)] placeholder-[var(--oc-muted)] outline-none"
          />
          <kbd className="px-2 py-0.5 rounded-lg bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[10px] font-mono text-[var(--oc-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {searching && results.length === 0 && (
            <div className="px-4 py-3 text-xs text-[var(--oc-muted)] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[var(--oc-accent)] animate-pulse" />
              <span>{isNl ? "Zoeken..." : "Searching..."}</span>
            </div>
          )}

          {items.length === 0 && !searching && (
            <div className="px-4 py-8 text-center text-sm text-[var(--oc-muted)]">
              {isNl ? "Geen resultaten gevonden." : "No results found."}
            </div>
          )}

          {items.map((item, idx) => {
            const active = idx === selectedIdx;
            if (item.kind === "symbol") {
              const r = item.data;
              return (
                <button
                  key={`sym-${r.symbol}-${r.exchange}`}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-2xl transition text-left ${
                    active
                      ? "bg-[var(--oc-elevated)]"
                      : "hover:bg-[var(--oc-elevated)]/60"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[var(--oc-accent)]/15 border border-[var(--oc-accent)]/30 text-[var(--oc-accent)] flex items-center justify-center text-xs font-mono font-bold shrink-0">
                      {r.symbol.slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm truncate">
                          {r.name || r.symbol}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[10px] font-mono text-[var(--oc-muted)] shrink-0">
                          {r.symbol}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                      {r.exchange || r.quote_type}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--oc-muted)]" />
                  </div>
                </button>
              );
            }

            if (item.kind === "country") {
              const c = item.data;
              return (
                <button
                  key={`cnt-${c.isoNumeric}`}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-2xl transition text-left ${
                    active
                      ? "bg-[var(--oc-elevated)]"
                      : "hover:bg-[var(--oc-elevated)]/60"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#089981]/15 border border-[#089981]/30 text-[#089981] flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-[var(--oc-muted)]">
                        {c.indexName} ({c.indexSymbol})
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[11px] text-[var(--oc-muted)]">
                    {isNl ? "Land" : "Country"}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={`nav-${item.id}`}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => executeItem(item)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-2xl transition text-left ${
                  active
                    ? "bg-[var(--oc-elevated)]"
                    : "hover:bg-[var(--oc-elevated)]/60"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[var(--oc-bg)] border border-[var(--oc-border)] text-[var(--oc-muted)] flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm">{item.label}</div>
                    <div className="text-[11px] text-[var(--oc-muted)]">
                      {item.sub}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--oc-muted)]" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
