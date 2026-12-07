import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriEnv } from "./services/marketData";
import { useTerminalStore } from "./store/useTerminalStore";
import { TopBar } from "./components/TopBar";
import { DrawingToolbar } from "./components/DrawingToolbar";
import { ChartPane } from "./components/ChartPane";
import { RightSidebar } from "./components/RightSidebar";
import { HomeScreen } from "./components/HomeScreen";
import { SettingsPage } from "./components/SettingsPage";
import { PortfolioPage } from "./components/PortfolioPage";
import { WorldMapPage } from "./components/WorldMapPage";
import { StartupSplash } from "./components/StartupSplash";

export function App() {
  const { activeView, previousView, layout, panes, toasts, dismissToast, showRightPanel } = useTerminalStore();
  const [showSplash, setShowSplash] = useState(true);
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
    activeView === "settings" || activeView === "portfolio" || activeView === "worldmap"
      ? previousView
      : activeView;
  const settingsOpen = activeView === "settings";
  const portfolioOpen = activeView === "portfolio";
  const worldMapOpen = activeView === "worldmap";

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--oc-bg)] text-[var(--oc-text)] overflow-hidden">
      {showSplash && <StartupSplash onDone={() => setShowSplash(false)} />}
      <div
        className={`flex-1 flex flex-col min-h-0 overflow-hidden transition-all duration-500 ease-out ${
          settingsOpen || portfolioOpen || worldMapOpen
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
