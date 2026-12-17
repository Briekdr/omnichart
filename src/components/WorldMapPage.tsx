import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Globe,
  Map as MapIcon,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { geoNaturalEarth1, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import { useTerminalStore } from "../store/useTerminalStore";
import { TRANSLATIONS } from "../utils/i18n";
import { fetchWatchlistQuotes } from "../services/marketData";

interface CountryIndexMeta {
  country: string;
  indexName: string;
  symbol: string;
}

const COUNTRY_INDICES: Record<string, CountryIndexMeta> = {
  "056": { country: "België", indexName: "BEL 20", symbol: "^BFX" },
  "528": { country: "Nederland", indexName: "AEX", symbol: "^AEX" },
  "840": { country: "Verenigde Staten", indexName: "S&P 500", symbol: "^GSPC" },
  "276": { country: "Duitsland", indexName: "DAX", symbol: "^GDAXI" },
  "250": { country: "Frankrijk", indexName: "CAC 40", symbol: "^FCHI" },
  "826": { country: "Verenigd Koninkrijk", indexName: "FTSE 100", symbol: "^FTSE" },
  "756": { country: "Zwitserland", indexName: "SMI", symbol: "^SSMI" },
  "724": { country: "Spanje", indexName: "IBEX 35", symbol: "^IBEX" },
  "380": { country: "Italië", indexName: "FTSE MIB", symbol: "FTSEMIB.MI" },
  "752": { country: "Zweden", indexName: "OMX Stockholm 30", symbol: "^OMX" },
  "578": { country: "Noorwegen", indexName: "OBX", symbol: "^OBX" },
  "040": { country: "Oostenrijk", indexName: "ATX", symbol: "^ATX" },
  "620": { country: "Portugal", indexName: "PSI 20", symbol: "PSI20.LS" },
  "616": { country: "Polen", indexName: "WIG 20", symbol: "WIG20.WA" },
  "124": { country: "Canada", indexName: "S&P/TSX", symbol: "^GSPTSE" },
  "484": { country: "Mexico", indexName: "IPC Mexico", symbol: "^MXX" },
  "076": { country: "Brazilië", indexName: "Bovespa", symbol: "^BVSP" },
  "392": { country: "Japan", indexName: "Nikkei 225", symbol: "^N225" },
  "156": { country: "China", indexName: "SSE Composite", symbol: "000001.SS" },
  "344": { country: "Hongkong", indexName: "Hang Seng", symbol: "^HSI" },
  "410": { country: "Zuid-Korea", indexName: "KOSPI", symbol: "^KS11" },
  "158": { country: "Taiwan", indexName: "TAIEX", symbol: "^TWII" },
  "356": { country: "India", indexName: "BSE Sensex", symbol: "^BSESN" },
  "360": { country: "Indonesië", indexName: "IDX Composite", symbol: "^JKSE" },
  "702": { country: "Singapore", indexName: "STI", symbol: "^STI" },
  "036": { country: "Australië", indexName: "ASX 200", symbol: "^AXJO" },
  "710": { country: "Zuid-Afrika", indexName: "JSE Top 40", symbol: "^J203.JO" },
  "682": { country: "Saoedi-Arabië", indexName: "Tadawul", symbol: "^TASI.SR" },
  "376": { country: "Israël", indexName: "TA-125", symbol: "^TA125.TA" },
  "792": { country: "Turkije", indexName: "BIST 100", symbol: "XU100.IS" },
};

interface GeoFeature {
  id?: string | number;
  properties?: { name?: string };
  geometry: unknown;
}

export const WorldMapPage: React.FC = () => {
  const { language, closeWorldMap, openCountryDashboard } =
    useTerminalStore();
  const t = TRANSLATIONS[language];

  const [closing, setClosing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"2d" | "3d">("3d");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState<[number, number]>([-10, -25]);
  const [quotes, setQuotes] = useState<
    Record<string, { price: number; changePercent: number }>
  >({});
  const [hovered, setHovered] = useState<{
    name: string;
    meta?: CountryIndexMeta;
    quote?: { price: number; changePercent: number };
    x: number;
    y: number;
  } | null>(null);

  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(closeWorldMap, 350);
  };

  const refreshQuotes = async () => {
    setLoading(true);
    const symbols = Object.values(COUNTRY_INDICES).map((c) => c.symbol);
    const data = await fetchWatchlistQuotes(symbols).catch(() => []);
    const map: Record<string, { price: number; changePercent: number }> = {};
    for (const q of data) {
      map[q.symbol.toUpperCase()] = {
        price: q.price,
        changePercent: q.changePercent,
      };
    }
    setQuotes(map);
    setLoading(false);
  };

  useEffect(() => {
    refreshQuotes();
    const timer = window.setInterval(refreshQuotes, 30000);
    return () => clearInterval(timer);
  }, []);

  const rawGeo = useMemo(() => {
    const topo = worldAtlas as unknown as {
      objects: { countries: unknown };
    };
    const geo = feature(
      topo as unknown as Parameters<typeof feature>[0],
      topo.objects.countries as Parameters<typeof feature>[1]
    ) as unknown as { features: GeoFeature[] };
    return {
      ...geo,
      features: geo.features.filter((f) => String(f.id ?? "") !== "010"),
    };
  }, []);

  const countries = useMemo(() => {
    if (mode === "2d") {
      const projection = geoNaturalEarth1().fitSize([960, 480], rawGeo as never);
      const pathGen = geoPath(projection);
      return rawGeo.features.map((f, idx) => {
        const iso = String(f.id ?? "").padStart(3, "0");
        const meta = COUNTRY_INDICES[iso];
        return {
          key: `${iso}-${idx}`,
          iso,
          name: meta?.country ?? f.properties?.name ?? "Unknown",
          d: pathGen(f as never) ?? "",
          meta,
        };
      });
    }

    const projection = geoOrthographic()
      .scale(220 * zoom)
      .translate([480, 240])
      .clipAngle(90)
      .rotate([rotation[0], rotation[1], 0]);
    const pathGen = geoPath(projection);

    return rawGeo.features.map((f, idx) => {
      const iso = String(f.id ?? "").padStart(3, "0");
      const meta = COUNTRY_INDICES[iso];
      return {
        key: `${iso}-${idx}`,
        iso,
        name: meta?.country ?? f.properties?.name ?? "Unknown",
        d: pathGen(f as never) ?? "",
        meta,
      };
    });
  }, [rawGeo, mode, zoom, rotation]);

  const openCountry = (iso: string, name: string, meta?: CountryIndexMeta) => {
    openCountryDashboard({
      isoNumeric: iso,
      name,
      indexName: meta?.indexName,
      indexSymbol: meta?.symbol,
    });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation([-10, -25]);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setZoom((z) => Math.max(1, Math.min(6, Number((z * factor).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    movedRef.current = false;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      movedRef.current = true;
    }
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    if (mode === "3d") {
      const sensitivity = 0.35 / Math.sqrt(zoom);
      setRotation(([lon, lat]) => [
        lon + dx * sensitivity,
        Math.max(-80, Math.min(80, lat - dy * sensitivity)),
      ]);
    } else if (zoom > 1) {
      setPan((p) => ({
        x: Math.max(-420 * (zoom - 1), Math.min(420 * (zoom - 1), p.x + dx)),
        y: Math.max(-220 * (zoom - 1), Math.min(220 * (zoom - 1), p.y + dy)),
      }));
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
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
            <Globe className="w-5 h-5 text-[var(--oc-accent)]" />
            <h1 className="text-lg font-semibold tracking-tight">
              {t.worldMap}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* 3D Globe / 2D Map Switcher */}
          <div className="flex gap-1 p-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)]">
            <button
              type="button"
              onClick={() => {
                setMode("3d");
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs transition ${
                mode === "3d"
                  ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t.map3d}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("2d");
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs transition ${
                mode === "2d"
                  ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-medium"
                  : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{t.map2d}</span>
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-3 text-xs px-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#089981]" />
              <span>{t.indexPositive}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f23645]" />
              <span>{t.indexNegative}</span>
            </span>
          </div>

          <button
            onClick={refreshQuotes}
            className="p-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* Main Map Canvas */}
      <div
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing"
      >
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 text-xs text-[var(--oc-muted)] px-3 py-1 rounded-full bg-[var(--oc-surface)]/80 border border-[var(--oc-border)] pointer-events-none select-none">
          {t.clickCountryHint}
        </div>

        <div className="w-full h-full flex items-center justify-center">
          <svg
            viewBox="0 0 960 480"
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full overflow-visible select-none"
          >
            {mode === "3d" && (
              <circle
                cx={480}
                cy={240}
                r={220 * zoom}
                fill="var(--oc-surface)"
                fillOpacity={0.45}
                stroke="var(--oc-border)"
                strokeWidth={1}
              />
            )}

            <g
              transform={
                mode === "2d"
                  ? `translate(${480 + pan.x}, ${240 + pan.y}) scale(${zoom}) translate(-480, -240)`
                  : undefined
              }
            >
              {countries.map((c) => {
                if (!c.d) return null;
                const quote = c.meta
                  ? quotes[c.meta.symbol.toUpperCase()]
                  : undefined;

                let fill = "var(--oc-surface)";
                let fillOpacity = 0.88;
                if (quote) {
                  fill = quote.changePercent >= 0 ? "#089981" : "#f23645";
                  fillOpacity = 0.78;
                } else if (c.meta) {
                  fill = "var(--oc-elevated)";
                }

                return (
                  <path
                    key={c.key}
                    d={c.d}
                    fill={fill}
                    fillOpacity={fillOpacity}
                    stroke="var(--oc-border)"
                    strokeWidth={mode === "2d" ? 0.7 / zoom : 0.7}
                    onMouseMove={(e) => {
                      setHovered({
                        name: c.name,
                        meta: c.meta,
                        quote,
                        x: e.clientX,
                        y: e.clientY,
                      });
                    }}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => {
                      if (!movedRef.current && c.iso && c.iso !== "000") {
                        openCountry(c.iso, c.name, c.meta);
                      }
                    }}
                    className="cursor-pointer hover:opacity-100"
                  />
                );
              })}
            </g>
          </svg>
        </div>

        {/* Zoom Controls Pill */}
        <div className="absolute bottom-7 right-8 flex items-center gap-1 p-1 rounded-full bg-[var(--oc-surface)] border border-[var(--oc-border)] shadow-xl">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z / 1.25).toFixed(2))))}
            className="p-2 rounded-full hover:bg-[var(--oc-elevated)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="px-2 text-xs font-mono text-[var(--oc-muted)] min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(6, Number((z * 1.25).toFixed(2))))}
            className="p-2 rounded-full hover:bg-[var(--oc-elevated)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-2 rounded-full hover:bg-[var(--oc-elevated)] text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
            title="Reset"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Floating Tooltip */}
        {hovered && (
          <div
            style={{
              left: Math.min(
                hovered.x + 16,
                (typeof window !== "undefined" ? window.innerWidth : 1920) - 240
              ),
              top: Math.max(hovered.y - 16, 80),
            }}
            className="fixed z-50 pointer-events-none px-4 py-2.5 rounded-2xl bg-[var(--oc-surface)] border border-[var(--oc-border)] shadow-2xl min-w-[190px]"
          >
            <div className="text-xs font-semibold">{hovered.name}</div>
            {hovered.meta ? (
              <div className="mt-1 flex items-center justify-between gap-4 text-xs">
                <span className="text-[var(--oc-muted)]">
                  {hovered.meta.indexName}
                </span>
                {hovered.quote ? (
                  <span
                    className={`font-mono font-semibold ${
                      hovered.quote.changePercent >= 0
                        ? "text-[#089981]"
                        : "text-[#f23645]"
                    }`}
                  >
                    {hovered.quote.price.toFixed(2)} (
                    {hovered.quote.changePercent >= 0 ? "+" : ""}
                    {hovered.quote.changePercent.toFixed(2)}%)
                  </span>
                ) : (
                  <span className="text-[var(--oc-muted)]">—</span>
                )}
              </div>
            ) : (
              <div className="text-[11px] text-[var(--oc-muted)] mt-0.5">
                {t.noMarketData}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
