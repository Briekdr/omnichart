import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriEnv } from "./services/marketData";
import { useTerminalStore } from "./store/useTerminalStore";
import { TRANSLATIONS } from "./utils/i18n";
import { TopBar } from "./components/TopBar";
import { DrawingToolbar } from "./components/DrawingToolbar";
import { ChartPane } from "./components/ChartPane";
import { RightSidebar } from "./components/RightSidebar";
import { HomeScreen } from "./components/HomeScreen";
import { SettingsPage } from "./components/SettingsPage";
import { PortfolioPage } from "./components/PortfolioPage";
import { WorldMapPage } from "./components/WorldMapPage";
import { WatchlistPage } from "./components/WatchlistPage";
import { CompanyDashboardPage } from "./components/CompanyDashboardPage";
import { CountryDashboardPage } from "./components/CountryDashboardPage";
import { CommandPalette } from "./components/CommandPalette";
import { ArticleReaderDrawer } from "./components/ArticleReaderDrawer";
import { OmniAIPage } from "./components/OmniAIPage";
import { ComparePage } from "./components/ComparePage";
import { MarketRadarPage } from "./components/MarketRadarPage";
import { StartupSplash } from "./components/StartupSplash";
import { runOmniBotCycle } from "./services/omniBotEngine";
import { runDaytradeBotCycle } from "./services/daytradeBotEngine";
import { runNasdaqFundedBotCycle } from "./services/nasdaqFundedBotEngine";

export function App() {
  const { activeView, previousView, layout, panes, toasts, dismissToast, showRightPanel, language, updateChannel, botEnabled, dayBotEnabled, nqBotEnabled } = useTerminalStore();

  // Background Omni Swing Bot loop (runs whenever app is open & botEnabled)
  useEffect(() => {
    if (!botEnabled) return;
    const initTimer = window.setTimeout(() => {
      runOmniBotCycle().catch(() => {});
    }, 3000);
    const interval = window.setInterval(() => {
      runOmniBotCycle().catch(() => {});
    }, 25000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [botEnabled]);

  // Background Omni Nasdaq 100K Funded Scalper loop (runs independently every 8s)
  useEffect(() => {
    if (!nqBotEnabled) return;
    const initTimer = window.setTimeout(() => {
      runNasdaqFundedBotCycle().catch(() => {});
    }, 1000);
    const interval = window.setInterval(() => {
      runNasdaqFundedBotCycle().catch(() => {});
    }, 8000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [nqBotEnabled]);
  useEffect(() => {
    if (!dayBotEnabled) return;
    const initTimer = window.setTimeout(() => {
      runDaytradeBotCycle().catch(() => {});
    }, 1500);
    const interval = window.setInterval(() => {
      runDaytradeBotCycle().catch(() => {});
    }, 10000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [dayBotEnabled]);
  const t = TRANSLATIONS[language];
  const [showSplash, setShowSplash] = useState(true);
  const [pendingUpdate, setPendingUpdate] = useState<{
    downloadUrl: string;
    buildId: string;
  } | null>(null);
  const [updatingApp, setUpdatingApp] = useState(false);

  // Silent background check for GitHub release updates on startup
  useEffect(() => {
    if (!isTauriEnv()) return;
    const timer = window.setTimeout(async () => {
      try {
        const cur = localStorage.getItem("omnichart_build_id");
        const res = await invoke<{
          available: boolean;
          download_url: string;
          build_id: string;
        }>("check_for_update", {
          channel: updateChannel,
          currentBuildId: cur,
        });
        if (res.available && res.download_url) {
          setPendingUpdate({
            downloadUrl: res.download_url,
            buildId: res.build_id,
          });
        }
      } catch {
        // offline or private repo
      }
    }, 3500);
    return () => clearTimeout(timer);
  }, [updateChannel]);
  const [leftWidth, setLeftWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem("omnichart_left_width"));
    return saved >= 48 && saved <= 240 ? saved : 52;
  });
  const [rightWidth, setRightWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem("omnichart_right_width"));
    return saved >= 260 && saved <= 640 ? saved : 340;
  });

  const startResizeLeft = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    let latestW = startW;
    const onMove = (ev: PointerEvent) => {
      latestW = Math.max(52, Math.min(240, startW + (ev.clientX - startX)));
      setLeftWidth(latestW);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      localStorage.setItem("omnichart_left_width", String(latestW));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startResizeRight = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    let latestW = startW;
    const onMove = (ev: PointerEvent) => {
      latestW = Math.max(260, Math.min(640, startW - (ev.clientX - startX)));
      setRightWidth(latestW);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      localStorage.setItem("omnichart_right_width", String(latestW));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      if (e.key === "F11" && isTauriEnv()) {
        e.preventDefault();
        const win = getCurrentWindow();
        const fs = await win.isFullscreen();
        await win.setFullscreen(!fs);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const visiblePanes =
    layout === "1"
      ? panes.slice(0, 1)
      : layout === "2h" || layout === "2v"
      ? panes.slice(0, 2)
      : panes.slice(0, 4);

  const gridClass =
    layout === "1"
      ? "grid-cols-1 grid-rows-1"
      : layout === "2h"
      ? "grid-cols-2 grid-rows-1"
      : layout === "2v"
      ? "grid-cols-1 grid-rows-2"
      : "grid-cols-2 grid-rows-2";

  const baseView =
    activeView === "settings" ||
    activeView === "portfolio" ||
    activeView === "worldmap" ||
    activeView === "watchlist" ||
    activeView === "company" ||
    activeView === "country" ||
    activeView === "omni-ai" ||
    activeView === "compare" ||
    activeView === "radar"
      ? previousView
      : activeView;
  const settingsOpen = activeView === "settings";
  const portfolioOpen = activeView === "portfolio";
  const worldMapOpen = activeView === "worldmap";
  const watchlistOpen = activeView === "watchlist";
  const companyOpen = activeView === "company";
  const countryOpen = activeView === "country";
  const omniAiOpen = activeView === "omni-ai";
  const compareOpen = activeView === "compare";
  const radarOpen = activeView === "radar";

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--oc-bg)] text-[var(--oc-text)] overflow-hidden">
      {showSplash && <StartupSplash onDone={() => setShowSplash(false)} />}
      <div
        className={`flex-1 flex flex-col min-h-0 overflow-hidden transition-all duration-500 ease-out ${
          settingsOpen ||
          portfolioOpen ||
          worldMapOpen ||
          watchlistOpen ||
          companyOpen ||
          countryOpen ||
          omniAiOpen ||
          compareOpen ||
          radarOpen
            ? "scale-[0.96] opacity-60 pointer-events-none"
            : "scale-100 opacity-100"
        }`}
      >
        {baseView === "home" ? (
          <HomeScreen />
        ) : (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-2 gap-2 bg-[var(--oc-bg)]">
            <TopBar />

            <div className="flex-1 flex min-h-0 overflow-hidden">
              <DrawingToolbar width={leftWidth} />

              {/* Left Resize Handle */}
              <div
                onPointerDown={startResizeLeft}
                className="w-2 shrink-0 cursor-col-resize flex items-center justify-center group"
              >
                <div className="w-[2px] h-10 rounded-full bg-transparent group-hover:bg-[var(--oc-accent)] transition-colors" />
              </div>

              <main
                className={`flex-1 grid ${gridClass} gap-2 min-w-0 min-h-0`}
              >
                {visiblePanes.map((pane) => (
                  <ChartPane key={pane.id} pane={pane} />
                ))}
              </main>

              {showRightPanel && (
                <>
                  {/* Right Resize Handle */}
                  <div
                    onPointerDown={startResizeRight}
                    className="w-2 shrink-0 cursor-col-resize flex items-center justify-center group"
                  >
                    <div className="w-[2px] h-10 rounded-full bg-transparent group-hover:bg-[var(--oc-accent)] transition-colors" />
                  </div>
                  <RightSidebar width={rightWidth} />
                </>
              )}
            </div>
          </div>
        )}
      </div>
      {settingsOpen && <SettingsPage />}
      {portfolioOpen && <PortfolioPage />}
      {worldMapOpen && <WorldMapPage />}
      {watchlistOpen && <WatchlistPage />}
      {companyOpen && <CompanyDashboardPage />}
      {countryOpen && <CountryDashboardPage />}
      {omniAiOpen && <OmniAIPage />}
      {compareOpen && <ComparePage />}
      {radarOpen && <MarketRadarPage />}
      <ArticleReaderDrawer />
      <CommandPalette />

      {/* Floating Auto-Update Pill */}
      {pendingUpdate && (
        <div className="fixed bottom-5 right-6 z-50 flex items-center gap-3 px-4 py-2.5 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-accent)] shadow-2xl text-xs">
          <span className="font-medium text-[var(--oc-text)]">
            {t.updateAvailable}
          </span>
          <button
            disabled={updatingApp}
            onClick={async () => {
              setUpdatingApp(true);
              localStorage.setItem("omnichart_build_id", pendingUpdate.buildId);
              await invoke("download_and_install_update", {
                downloadUrl: pendingUpdate.downloadUrl,
              }).catch(() => setUpdatingApp(false));
            }}
            className="flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold hover:opacity-90 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{updatingApp ? t.updating : t.updateNow}</span>
          </button>
          <button
            onClick={() => setPendingUpdate(null)}
            className="text-[var(--oc-muted)] hover:text-[var(--oc-text)] px-1"
          >
            {t.later}
          </button>
        </div>
      )}

      {/* Live Price Alert Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 left-14 z-50 space-y-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-md bg-[#1e222d] border border-[#089981] text-white text-xs font-mono shadow-2xl"
            >
              <span>{t.message}</span>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-[#787b86] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
