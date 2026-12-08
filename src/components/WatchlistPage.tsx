import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Bell,
  CandlestickChart,
  FolderPlus,
  List,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import { TRANSLATIONS } from "../utils/i18n";
import {
  fetchWatchlistQuotes,
  searchSymbols,
  SymbolSearchResult,
} from "../services/marketData";
import { MiniSparkline } from "./MiniSparkline";

export const WatchlistPage: React.FC = () => {
  const {
    language,
    watchlistFolders,
    activeFolderId,
    setActiveFolderId,
    createWatchlistFolder,
    deleteWatchlistFolder,
    addSymbolToFolder,
    removeSymbolFromFolder,
    updateWatchlistPrices,
    closeWatchlist,
    setActiveSymbol,
    setActiveView,
    addAlert,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];
  const [closing, setClosing] = useState(false);

  const [newFolderName, setNewFolderName] = useState("");
  const [addQuery, setAddQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);
  const [addingBusy, setAddingBusy] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [sortKey, setSortKey] = useState<"name" | "price" | "sinceStart" | "change">("sinceStart");
  const [sortAsc, setSortAsc] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sparklines, setSparklines] = useState<Record<string, number[]>>({});

  const [alertTargetSymbol, setAlertTargetSymbol] = useState<string | null>(null);
  const [alertPrice, setAlertPrice] = useState("");
  const [alertCond, setAlertCond] = useState<"above" | "below">("above");

  const activeFolder =
    watchlistFolders.find((f) => f.id === activeFolderId) ??
    watchlistFolders[0] ??
    null;

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(closeWatchlist, 350);
  };

  useEffect(() => {
    const q = addQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      const res = await searchSymbols(q);
      if (active) setSearchResults(res.slice(0, 6));
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [addQuery]);

  const refreshAll = async () => {
    const allSyms = Array.from(
      new Set(watchlistFolders.flatMap((f) => f.items.map((i) => i.symbol)))
    );
    if (allSyms.length === 0) return;
    setRefreshing(true);
    const quotes = await fetchWatchlistQuotes(allSyms).catch(() => []);
    if (quotes.length > 0) {
      updateWatchlistPrices(quotes);
      const spMap: Record<string, number[]> = {};
      for (const q of quotes) {
        if (q.sparkline) spMap[q.symbol.toUpperCase()] = q.sparkline;
      }
      setSparklines((prev) => ({ ...prev, ...spMap }));
    }
    setRefreshing(false);
  };

  useEffect(() => {
    refreshAll();
    const timer = window.setInterval(refreshAll, 12000);
    return () => clearInterval(timer);
  }, [watchlistFolders.length, activeFolder?.items.length]);

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    createWatchlistFolder(newFolderName.trim());
    setNewFolderName("");
  };

  const addWithStartPrice = async (symbol: string, name: string) => {
    if (!activeFolder) return;
    setAddingBusy(true);
    try {
      const quotes = await fetchWatchlistQuotes([symbol]).catch(() => []);
      const startPrice = quotes[0]?.price;
      addSymbolToFolder(activeFolder.id, symbol, name, startPrice);
      if (quotes.length > 0) updateWatchlistPrices(quotes);
    } finally {
      setAddingBusy(false);
      setAddQuery("");
      setSearchResults([]);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = addQuery.trim();
    if (!q || !activeFolder) return;
    if (searchResults.length > 0) {
      await addWithStartPrice(searchResults[0].symbol, searchResults[0].name);
    } else {
      const res = await searchSymbols(q);
      if (res.length > 0) {
        await addWithStartPrice(res[0].symbol, res[0].name);
      } else {
        await addWithStartPrice(q, q);
      }
    }
  };

  const rows = useMemo(() => {
    if (!activeFolder) return [];
    const q = filterText.trim().toLowerCase();
    return activeFolder.items
      .filter(
        (w) =>
          !q ||
          w.symbol.toLowerCase().includes(q) ||
          w.name.toLowerCase().includes(q)
      )
      .map((w) => {
        const cur = w.price ?? w.addedPrice;
        const start = w.addedPrice ?? cur;
        const sinceDiff =
          cur !== undefined && start !== undefined ? cur - start : 0;
        const sincePct =
          cur !== undefined && start !== undefined && start > 0
            ? ((cur - start) / start) * 100
            : 0;
        return { ...w, startPrice: start, sinceDiff, sincePct };
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === "name") cmp = a.symbol.localeCompare(b.symbol);
        else if (sortKey === "price") cmp = (a.price ?? 0) - (b.price ?? 0);
        else if (sortKey === "sinceStart") cmp = a.sincePct - b.sincePct;
        else cmp = (a.changePercent ?? 0) - (b.changePercent ?? 0);
        return sortAsc ? cmp : -cmp;
      });
  }, [activeFolder, filterText, sortKey, sortAsc]);

  const toggleSort = (key: "name" | "price" | "sinceStart" | "change") => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(key === "name");
    }
  };

  return (
    <div
      className={`fixed inset-0 z-40 h-screen w-screen bg-[var(--oc-bg)] text-[var(--oc-text)] flex flex-col overflow-hidden ${
        closing ? "portfolio-screen-out" : "portfolio-screen-in"
      }`}
    >
      {/* Top Bar */}
      <header className="h-20 px-10 border-b border-[var(--oc-border)] bg-[var(--oc-surface)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <button
            onClick={handleClose}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-sm font-medium text-[var(--oc-text)] transition-transform active:scale-[0.97]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.back}</span>
          </button>
          <div className="flex items-center gap-2.5">
            <List className="w-5 h-5 text-[var(--oc-accent)]" />
            <h1 className="text-lg font-semibold tracking-tight">
              {t.watchlistTitle}
            </h1>
          </div>
        </div>

        <button
          onClick={refreshAll}
          className="p-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-10 py-8">
        <div className="max-w-[1440px] w-full mx-auto space-y-6">
          {/* Folder Bar + New Folder Creator */}
          <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {watchlistFolders.map((folder) => {
                const isActive = activeFolder?.id === folder.id;
                return (
                  <div
                    key={folder.id}
                    className={`flex items-center gap-1.5 pl-4 pr-2 py-1.5 rounded-full border text-sm transition ${
                      isActive
                        ? "bg-[var(--oc-accent)] border-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                        : "bg-[var(--oc-bg)] border-[var(--oc-border)] text-[var(--oc-text)] hover:bg-[var(--oc-elevated)]"
                    }`}
                  >
                    <button
                      onClick={() => setActiveFolderId(folder.id)}
                      className="flex items-center gap-2"
                    >
                      <span>{folder.name}</span>
                      <span className="text-xs font-mono opacity-75">
                        {folder.items.length}
                      </span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteWatchlistFolder(folder.id);
                      }}
                      className="p-1 rounded-full hover:bg-black/15 opacity-70 hover:opacity-100 transition"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCreateFolder} className="flex items-center gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={t.newFolderPlaceholder}
                className="w-48 bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full px-4 py-2 text-xs outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:bg-[var(--oc-accent)] hover:text-[var(--oc-accent-fg)] border border-[var(--oc-border)] text-xs font-medium transition"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{t.createFolder}</span>
              </button>
            </form>
          </div>

          {!activeFolder ? (
            <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-12 text-center text-sm text-[var(--oc-muted)]">
              {t.noFoldersYet}
            </div>
          ) : (
            <>
              {/* Add Symbol to Active Folder */}
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-xl">
                  <form onSubmit={handleAddSubmit} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[var(--oc-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={addQuery}
                        onChange={(e) => setAddQuery(e.target.value)}
                        placeholder={t.tickerPlaceholder}
                        className="w-full bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full pl-10 pr-4 py-2.5 text-sm outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={addingBusy}
                      className="px-5 py-2.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 disabled:opacity-50 text-sm font-semibold flex items-center gap-1.5 transition shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{addingBusy ? "..." : t.open}</span>
                    </button>
                  </form>

                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-12 bg-[var(--oc-surface)] border border-[var(--oc-border)] rounded-2xl shadow-2xl z-50 max-h-64 overflow-y-auto p-1.5">
                      {searchResults.map((r) => (
                        <button
                          key={`${r.symbol}-${r.exchange}`}
                          type="button"
                          onClick={() => addWithStartPrice(r.symbol, r.name)}
                          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl hover:bg-[var(--oc-elevated)] text-left text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-mono font-semibold">{r.symbol}</span>
                            <span className="text-[var(--oc-muted)] ml-2 truncate">
                              {r.name}
                            </span>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--oc-bg)] text-[var(--oc-muted)] shrink-0">
                            {r.exchange || r.quote_type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder={t.filterInList}
                  className="w-56 bg-[var(--oc-bg)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full px-4 py-2 text-xs outline-none"
                />
              </div>

              {/* Folder Holdings Table */}
              <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] overflow-hidden">
                <div className="px-6 py-3.5 border-b border-[var(--oc-border)] flex items-center justify-between text-xs text-[var(--oc-muted)]">
                  <button
                    onClick={() => toggleSort("name")}
                    className="flex items-center gap-1.5 hover:text-[var(--oc-text)] transition"
                  >
                    <span>{t.sortName}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>

                  <div className="flex items-center gap-8">
                    <span className="hidden md:inline min-w-[80px] text-right">
                      {t.addedPrice}
                    </span>
                    <button
                      onClick={() => toggleSort("price")}
                      className="flex items-center gap-1.5 hover:text-[var(--oc-text)] transition min-w-[85px] justify-end"
                    >
                      <span>{t.sortPrice}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => toggleSort("sinceStart")}
                      className="flex items-center gap-1.5 hover:text-[var(--oc-text)] transition min-w-[120px] justify-end"
                    >
                      <span>{t.sinceStart}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => toggleSort("change")}
                      className="hidden sm:flex items-center gap-1.5 hover:text-[var(--oc-text)] transition min-w-[85px] justify-end"
                    >
                      <span>{t.change24h}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                    <span className="w-36 text-right hidden sm:inline">
                      {t.openChart} / {t.setAlert}
                    </span>
                  </div>
                </div>

                {rows.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[var(--oc-muted)]">
                    {t.emptyFolderHint}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--oc-border)]">
                    {rows.map((item) => {
                      const pct24 = item.changePercent ?? 0;
                      const isUp24 = pct24 >= 0;
                      const isUpStart = item.sincePct >= 0;
                      const isSettingAlert = alertTargetSymbol === item.symbol;

                      return (
                        <div
                          key={item.symbol}
                          className="px-6 py-3.5 hover:bg-[var(--oc-elevated)]/50 transition"
                        >
                          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
                            <button
                              onClick={() => {
                                setActiveSymbol(item.symbol, item.name);
                                setActiveView("terminal");
                              }}
                              className="text-left min-w-[180px] group"
                            >
                              <div className="font-mono font-semibold text-sm group-hover:text-[var(--oc-accent)] transition">
                                {item.symbol}
                              </div>
                              <div className="text-xs text-[var(--oc-muted)]">
                                {item.name}
                              </div>
                            </button>

                            <div className="flex items-center gap-8 font-mono text-sm">
                              <div className="hidden lg:flex items-center">
                                <MiniSparkline
                                  data={sparklines[item.symbol.toUpperCase()]}
                                  positive={isUp24}
                                  width={68}
                                  height={22}
                                />
                              </div>
                              <div className="hidden md:block min-w-[80px] text-right text-[var(--oc-muted)]">
                                {item.startPrice !== undefined
                                  ? item.startPrice.toFixed(item.startPrice < 10 ? 4 : 2)
                                  : "—"}
                              </div>

                              <div className="min-w-[85px] text-right font-medium">
                                {item.price !== undefined
                                  ? item.price.toFixed(item.price < 10 ? 4 : 2)
                                  : "—"}
                              </div>

                              {/* Since Start */}
                              <div className="min-w-[120px] flex justify-end">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                    isUpStart
                                      ? "bg-[#089981]/15 text-[#089981]"
                                      : "bg-[#f23645]/15 text-[#f23645]"
                                  }`}
                                >
                                  {isUpStart ? (
                                    <TrendingUp className="w-3 h-3" />
                                  ) : (
                                    <TrendingDown className="w-3 h-3" />
                                  )}
                                  {isUpStart ? "+" : ""}
                                  {item.sincePct.toFixed(2)}%
                                </span>
                              </div>

                              {/* 24h % */}
                              <div className="hidden sm:flex min-w-[85px] justify-end">
                                <span
                                  className={`text-xs ${
                                    isUp24 ? "text-[#089981]" : "text-[#f23645]"
                                  }`}
                                >
                                  {item.changePercent !== undefined
                                    ? `${isUp24 ? "+" : ""}${pct24.toFixed(2)}%`
                                    : "—"}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 w-36 justify-end">
                                <button
                                  onClick={() => {
                                    setActiveSymbol(item.symbol, item.name);
                                    setActiveView("terminal");
                                  }}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-accent)] hover:text-[var(--oc-accent-fg)] border border-[var(--oc-border)] text-xs font-sans transition"
                                >
                                  <CandlestickChart className="w-3.5 h-3.5" />
                                  <span>{t.openChart}</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setAlertTargetSymbol(
                                      isSettingAlert ? null : item.symbol
                                    );
                                    setAlertPrice(
                                      item.price !== undefined
                                        ? item.price.toFixed(2)
                                        : ""
                                    );
                                  }}
                                  className="p-2 rounded-full bg-[var(--oc-bg)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[#089981] transition"
                                  title={t.setAlert}
                                >
                                  <Bell className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  onClick={() =>
                                    removeSymbolFromFolder(activeFolder.id, item.symbol)
                                  }
                                  className="p-2 rounded-full text-[var(--oc-muted)] hover:text-[#f23645] hover:bg-[#f23645]/10 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {isSettingAlert && (
                            <div className="mt-3 pt-3 border-t border-[var(--oc-border)] flex flex-wrap items-center gap-2 text-xs">
                              <select
                                value={alertCond}
                                onChange={(e) =>
                                  setAlertCond(e.target.value as "above" | "below")
                                }
                                className="bg-[var(--oc-bg)] border border-[var(--oc-border)] rounded-full px-3 py-1.5 outline-none"
                              >
                                <option value="above">{t.above}</option>
                                <option value="below">{t.below}</option>
                              </select>
                              <input
                                type="number"
                                step="any"
                                value={alertPrice}
                                onChange={(e) => setAlertPrice(e.target.value)}
                                placeholder={t.targetPrice}
                                className="w-36 bg-[var(--oc-bg)] border border-[var(--oc-border)] rounded-full px-3.5 py-1.5 font-mono outline-none"
                              />
                              <button
                                onClick={() => {
                                  const p = parseFloat(alertPrice);
                                  if (!isNaN(p) && p > 0) {
                                    addAlert(item.symbol, alertCond, p);
                                    setAlertTargetSymbol(null);
                                  }
                                }}
                                className="px-4 py-1.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                              >
                                {t.setAlert}
                              </button>
                              <button
                                onClick={() => setAlertTargetSymbol(null)}
                                className="px-3 py-1.5 text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
