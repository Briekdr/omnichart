import React, { useState } from "react";
import {
  ArrowLeft,
  Bell,
  Bot,
  CandlestickChart,
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  Globe,
  Maximize2,
  Monitor,
  Palette,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useTerminalStore } from "../store/useTerminalStore";
import { isTauriEnv } from "../services/marketData";
import { THEMES, ThemeId } from "../utils/themes";
import { LANGUAGE_OPTIONS, TRANSLATIONS } from "../utils/i18n";

type SettingsSection = "general" | "themes" | "ai" | "charts" | "data";

const THEME_ORDER: ThemeId[] = ["navy", "forest", "oxblood", "mint", "bw", "white-blue"];

const AI_PRESETS = [
  {
    id: "gemini",
    label: "Google Gemini",
    apiUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.5-flash",
    placeholder: "AIza...",
  },
  {
    id: "openai",
    label: "OpenAI",
    apiUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    placeholder: "sk-...",
  },
  {
    id: "groq",
    label: "Groq (Gratis)",
    apiUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    placeholder: "gsk_...",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    apiUrl: "https://openrouter.ai/api/v1",
    model: "anthropic/claude-3.5-sonnet",
    placeholder: "sk-or-...",
  },
  {
    id: "ollama",
    label: "Ollama (Lokaal)",
    apiUrl: "http://localhost:11434/v1",
    model: "llama3.2",
    placeholder: "Niet nodig",
  },
];

export const SettingsPage: React.FC = () => {
  const {
    closeSettings,
    settingsOrigin,
    theme,
    setTheme,
    language,
    setLanguage,
    updateChannel,
    setUpdateChannel,
    homeDockMode,
    setHomeDockMode,
    aiSettings,
    updateAISettings,
    layout,
    setLayout,
    alerts,
    watchlist,
  } = useTerminalStore();

  const t = TRANSLATIONS[language];

  const SECTIONS: Array<{
    id: SettingsSection;
    label: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "general",
      label: t.secGeneral,
      desc: t.secGeneralDesc,
      icon: <Monitor className="w-4 h-4" />,
    },
    {
      id: "themes",
      label: t.secThemes,
      desc: t.secThemesDesc,
      icon: <Palette className="w-4 h-4" />,
    },
    {
      id: "ai",
      label: t.secAI,
      desc: t.secAIDesc,
      icon: <Bot className="w-4 h-4" />,
    },
    {
      id: "charts",
      label: t.secCharts,
      desc: t.secChartsDesc,
      icon: <CandlestickChart className="w-4 h-4" />,
    },
    {
      id: "data",
      label: t.secData,
      desc: t.secDataDesc,
      icon: <Database className="w-4 h-4" />,
    },
  ];

  const [activeSection, setActiveSection] = useState<SettingsSection>("general");
  const [savedNotice, setSavedNotice] = useState(false);
  const [closing, setClosing] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [aiTestStatus, setAiTestStatus] = useState<
    { ok: boolean; msg: string } | null
  >(null);
  const [testingAi, setTestingAi] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<{
    checked: boolean;
    available: boolean;
    downloadUrl: string;
    buildId: string;
  } | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);

  const vw = typeof window !== "undefined" ? window.innerWidth : 1920;
  const vh = typeof window !== "undefined" ? window.innerHeight : 1080;
  const originX = settingsOrigin?.x ?? vw - 180;
  const originY = settingsOrigin?.y ?? 40;
  const dx = originX - vw / 2;
  const dy = originY - vh / 2;

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(closeSettings, 390);
  };

  const triggerSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      onClick={handleClose}
      className={`fixed inset-0 z-40 h-screen w-screen bg-black/55 backdrop-blur-md flex items-center justify-center px-8 py-8 overflow-hidden ${
        closing ? "settings-backdrop-out" : "settings-backdrop-in"
      }`}
    >
      {/* Centered Morphing Settings Card */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={
          {
            "--dx": `${dx}px`,
            "--dy": `${dy}px`,
          } as React.CSSProperties
        }
        className={`w-full max-w-5xl h-full max-h-[700px] flex flex-col rounded-3xl bg-[var(--oc-bg)] text-[var(--oc-text)] border border-[var(--oc-border)] shadow-[0_32px_96px_rgba(0,0,0,0.65)] overflow-hidden ${
          closing ? "settings-card-out" : "settings-card-in"
        }`}
      >
        {/* Top Bar inside Card */}
        <header className="h-16 px-8 border-b border-[var(--oc-border)] bg-[var(--oc-surface)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-4">
            <button
              onClick={handleClose}
              className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-medium text-[var(--oc-text)] transition-transform active:scale-[0.97]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.back}</span>
            </button>
            <h1 className="text-base font-semibold tracking-tight">
              {t.settingsTitle}
            </h1>
          </div>

          {savedNotice && (
            <span className="px-3.5 py-1 rounded-full bg-[#089981]/15 border border-[#089981]/30 text-[#089981] text-xs font-medium">
              {t.saved}
            </span>
          )}
        </header>

        {/* Left Headings + Right Content */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left-Aligned Navigation Headings */}
          <aside className="w-80 border-r border-[var(--oc-border)] p-6 space-y-2 overflow-y-auto shrink-0">
            {SECTIONS.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl text-left transition-all ${
                    active
                      ? "bg-[var(--oc-elevated)] border border-[var(--oc-accent)] text-[var(--oc-text)]"
                      : "border border-transparent text-[var(--oc-muted)] hover:bg-[var(--oc-surface)] hover:text-[var(--oc-text)]"
                  }`}
                >
                  <div
                    className={`p-2.5 rounded-xl transition-colors ${
                      active
                        ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)]"
                        : "bg-[var(--oc-surface)] text-[var(--oc-muted)]"
                    }`}
                  >
                    {sec.icon}
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{sec.label}</div>
                    <div className="text-xs text-[var(--oc-muted)] mt-0.5">
                      {sec.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Right Detail Area */}
          <main className="flex-1 overflow-y-auto p-10">
            <div className="max-w-2xl space-y-6">
            {/* GENERAL */}
            {activeSection === "general" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold">{t.secGeneral}</h2>
                  <p className="text-xs text-[var(--oc-muted)] mt-1">
                    {t.secGeneralDesc}
                  </p>
                </div>

                {/* Language Selector */}
                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-[var(--oc-accent)]" />
                    <div>
                      <div className="text-sm font-medium">{t.languageTitle}</div>
                      <div className="text-xs text-[var(--oc-muted)] mt-0.5">
                        {t.languageDesc}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const active = language === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => {
                            setLanguage(opt.id);
                            triggerSaved();
                          }}
                          className={`px-3.5 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between transition ${
                            active
                              ? "bg-[var(--oc-accent)] border-[var(--oc-accent)] text-[var(--oc-accent-fg)]"
                              : "bg-[var(--oc-bg)] border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span className="font-mono text-[10px] opacity-75">
                            {opt.native}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Home Dock Layout Mode (Compact vs Extended) */}
                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium">
                      {language === "nl"
                        ? "Startscherm-balk"
                        : language === "de"
                        ? "Startseiten-Leiste"
                        : language === "fr"
                        ? "Barre d'accueil"
                        : "Home Navigation Bar"}
                    </div>
                    <div className="text-xs text-[var(--oc-muted)] mt-0.5 max-w-md leading-relaxed">
                      {language === "nl"
                        ? "Kies tussen een rustig compact menu of alle snelkoppelingen direct naast elkaar."
                        : language === "de"
                        ? "Wählen Sie zwischen einem ruhigen kompakten Menü oder allen Verknüpfungen nebeneinander."
                        : language === "fr"
                        ? "Choisissez entre un menu compact épuré ou tous les raccourcis côte à côte."
                        : "Choose between a clean compact menu or all shortcuts side by side."}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--oc-bg)] border border-[var(--oc-border)] text-xs">
                    {(
                      [
                        {
                          id: "compact",
                          label:
                            language === "de"
                              ? "Kompakt"
                              : "Compact",
                        },
                        {
                          id: "extended",
                          label:
                            language === "nl"
                              ? "Uitgebreid"
                              : language === "de"
                              ? "Erweitert"
                              : language === "fr"
                              ? "Étendu"
                              : "Extended",
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setHomeDockMode(opt.id);
                          triggerSaved();
                        }}
                        className={`px-3.5 py-1.5 rounded-full font-medium transition ${
                          homeDockMode === opt.id
                            ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] font-semibold"
                            : "text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Fullscreen Toggle */}
                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium">{t.fullscreenTitle}</div>
                    <div className="text-xs text-[var(--oc-muted)] mt-0.5">
                      {t.fullscreenDesc}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!isTauriEnv()) return;
                      const win = getCurrentWindow();
                      await win.setFullscreen(!(await win.isFullscreen()));
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-medium transition shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>{t.toggleF11}</span>
                  </button>
                </div>

                {/* Beta Versions Toggle */}
                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium">{t.updateChannelTitle}</div>
                      <div className="text-xs text-[var(--oc-muted)] mt-0.5 max-w-md leading-relaxed">
                        {t.updateChannelDesc}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={updateChannel === "beta"}
                      onClick={() => {
                        setUpdateChannel(updateChannel === "beta" ? "main" : "beta");
                        setUpdateStatus(null);
                        triggerSaved();
                      }}
                      className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 ${
                        updateChannel === "beta"
                          ? "bg-[var(--oc-accent)]"
                          : "bg-[var(--oc-bg)] border border-[var(--oc-border)]"
                      }`}
                    >
                      <span
                        className={`absolute top-1 left-1 w-5 h-5 rounded-full transition-transform duration-200 ${
                          updateChannel === "beta"
                            ? "translate-x-5 bg-[var(--oc-accent-fg)]"
                            : "translate-x-0 bg-[var(--oc-muted)]"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--oc-border)]">
                    <div className="text-xs text-[var(--oc-muted)]">
                      {updateStatus?.checked
                        ? updateStatus.available
                          ? t.updateAvailable
                          : t.upToDate
                        : `GitHub: Briekdr/omnichart (${updateChannel}-latest)`}
                    </div>

                    {updateStatus?.available ? (
                      <button
                        disabled={installingUpdate}
                        onClick={async () => {
                          if (!isTauriEnv()) return;
                          setInstallingUpdate(true);
                          localStorage.setItem(
                            "omnichart_build_id",
                            updateStatus.buildId
                          );
                          await invoke("download_and_install_update", {
                            downloadUrl: updateStatus.downloadUrl,
                          }).catch(() => setInstallingUpdate(false));
                        }}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] text-xs font-semibold transition shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{installingUpdate ? t.updating : t.updateNow}</span>
                      </button>
                    ) : (
                      <button
                        disabled={checkingUpdate}
                        onClick={async () => {
                          if (!isTauriEnv()) return;
                          setCheckingUpdate(true);
                          try {
                            const cur =
                              localStorage.getItem("omnichart_build_id") ?? null;
                            const res = await invoke<{
                              available: boolean;
                              download_url: string;
                              build_id: string;
                            }>("check_for_update", {
                              channel: updateChannel,
                              currentBuildId: cur,
                            });
                            setUpdateStatus({
                              checked: true,
                              available: Boolean(
                                res.download_url && res.build_id !== cur
                              ),
                              downloadUrl: res.download_url,
                              buildId: res.build_id,
                            });
                          } finally {
                            setCheckingUpdate(false);
                          }
                        }}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-medium transition shrink-0"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            checkingUpdate ? "animate-spin" : ""
                          }`}
                        />
                        <span>{t.checkUpdates}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* THEMES */}
            {activeSection === "themes" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold">{t.secThemes}</h2>
                  <p className="text-xs text-[var(--oc-muted)] mt-1">
                    {t.themesDesc}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  {THEME_ORDER.map((id) => {
                    const t = THEMES[id];
                    const selected = theme === id;
                    return (
                      <button
                        key={id}
                        onClick={() => {
                          setTheme(id);
                          triggerSaved();
                        }}
                        className={`p-4 rounded-3xl border text-left transition-transform duration-150 hover:-translate-y-0.5 ${
                          selected
                            ? "border-[var(--oc-accent)] bg-[var(--oc-elevated)] shadow-lg"
                            : "border-[var(--oc-border)] bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)]"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-3">
                          {/* Mini Color Swatches */}
                          <div className="flex items-center gap-1.5">
                            {t.swatches.map((hex, i) => (
                              <span
                                key={i}
                                className="w-6 h-6 rounded-full border border-black/15 shadow-sm"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          {selected && (
                            <span className="w-6 h-6 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] flex items-center justify-center">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-semibold">{t.name}</div>
                        <div className="text-xs text-[var(--oc-muted)] mt-0.5">
                          {t.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI ENGINE */}
            {activeSection === "ai" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold">{t.secAI}</h2>
                  <p className="text-xs text-[var(--oc-muted)] mt-1">
                    {t.aiSubtitle}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    onClick={() => {
                      updateAISettings({ provider: "local" });
                      triggerSaved();
                    }}
                    className={`p-5 rounded-3xl border text-left transition ${
                      aiSettings.provider === "local"
                        ? "border-[var(--oc-accent)] bg-[var(--oc-elevated)]"
                        : "border-[var(--oc-border)] bg-[var(--oc-surface)]"
                    }`}
                  >
                    <div className="text-sm font-semibold">
                      {t.aiLocalTitle}
                    </div>
                    <div className="text-xs text-[var(--oc-muted)] mt-1.5 leading-relaxed">
                      {t.aiLocalDesc}
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      updateAISettings({ provider: "openai-compatible" });
                      triggerSaved();
                    }}
                    className={`p-5 rounded-3xl border text-left transition ${
                      aiSettings.provider === "openai-compatible"
                        ? "border-[var(--oc-accent)] bg-[var(--oc-elevated)]"
                        : "border-[var(--oc-border)] bg-[var(--oc-surface)]"
                    }`}
                  >
                    <div className="text-sm font-semibold">
                      {t.aiExternalTitle}
                    </div>
                    <div className="text-xs text-[var(--oc-muted)] mt-1.5 leading-relaxed">
                      {t.aiExternalDesc}
                    </div>
                  </button>
                </div>

                {aiSettings.provider === "openai-compatible" && (
                  <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-6 space-y-5 text-xs">
                    {/* Step 1: 1-Click Provider Presets */}
                    <div className="space-y-2">
                      <div className="text-[var(--oc-muted)] font-medium">
                        {language === "nl"
                          ? "1. Kies je aanbieder (vult URL & model automatisch in)"
                          : "1. Choose provider (auto-fills URL & model)"}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {AI_PRESETS.map((p) => {
                          const active =
                            aiSettings.apiUrl.replace(/\/$/, "") === p.apiUrl;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                updateAISettings({
                                  apiUrl: p.apiUrl,
                                  model: p.model,
                                });
                                setAiTestStatus(null);
                                triggerSaved();
                              }}
                              className={`px-3.5 py-2 rounded-full border text-xs font-medium transition ${
                                active
                                  ? "bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] border-transparent font-semibold"
                                  : "bg-[var(--oc-elevated)] border-[var(--oc-border)] text-[var(--oc-text)] hover:border-[var(--oc-accent)]/50"
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Step 2: API Key */}
                    <div>
                      <label className="block text-[var(--oc-muted)] font-medium mb-1.5">
                        {language === "nl"
                          ? "2. Plak je API-sleutel (niet nodig voor Ollama)"
                          : "2. Paste your API key (optional for local Ollama)"}
                      </label>
                      <div className="relative">
                        <input
                          type={showApiKey ? "text" : "password"}
                          value={aiSettings.apiKey}
                          onChange={(e) => {
                            updateAISettings({ apiKey: e.target.value });
                            setAiTestStatus(null);
                            triggerSaved();
                          }}
                          placeholder={
                            AI_PRESETS.find(
                              (p) =>
                                p.apiUrl === aiSettings.apiUrl.replace(/\/$/, "")
                            )?.placeholder || "sk-..."
                          }
                          className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl pl-4 pr-11 py-2.5 text-[var(--oc-text)] font-mono outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--oc-muted)] hover:text-[var(--oc-text)] p-1"
                        >
                          {showApiKey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Step 3: URL & Model (Side-by-side) */}
                    <div className="grid sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[var(--oc-muted)] mb-1.5">
                          {t.modelName}
                        </label>
                        <input
                          type="text"
                          value={aiSettings.model}
                          onChange={(e) => {
                            updateAISettings({ model: e.target.value });
                            setAiTestStatus(null);
                            triggerSaved();
                          }}
                          placeholder="gemini-3.5-flash"
                          className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl px-4 py-2.5 text-[var(--oc-text)] font-mono outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[var(--oc-muted)] mb-1.5">
                          API Base URL
                        </label>
                        <input
                          type="text"
                          value={aiSettings.apiUrl}
                          onChange={(e) => {
                            updateAISettings({ apiUrl: e.target.value });
                            setAiTestStatus(null);
                            triggerSaved();
                          }}
                          placeholder="https://api.openai.com/v1"
                          className="w-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-2xl px-4 py-2.5 text-[var(--oc-text)] font-mono outline-none"
                        />
                      </div>
                    </div>

                    {/* Test Connection Button */}
                    <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                      <button
                        type="button"
                        disabled={testingAi}
                        onClick={async () => {
                          setTestingAi(true);
                          setAiTestStatus(null);
                          try {
                            const base = aiSettings.apiUrl.replace(/\/$/, "");
                            const url = base.endsWith("/chat/completions")
                              ? base
                              : `${base}/chat/completions`;
                            const headers: Record<string, string> = {
                              "Content-Type": "application/json",
                            };
                            if (aiSettings.apiKey.trim()) {
                              headers["Authorization"] = `Bearer ${aiSettings.apiKey.trim()}`;
                            }
                            const resp = await fetch(url, {
                              method: "POST",
                              headers,
                              body: JSON.stringify({
                                model: aiSettings.model || "gpt-4o-mini",
                                messages: [{ role: "user", content: "Hi" }],
                                max_tokens: 5,
                              }),
                            });
                            if (resp.ok) {
                              setAiTestStatus({
                                ok: true,
                                msg:
                                  language === "nl"
                                    ? "Verbonden ✓ Klaar voor Omni AI"
                                    : "Connected ✓ Ready for Omni AI",
                              });
                            } else {
                              setAiTestStatus({
                                ok: false,
                                msg: `HTTP ${resp.status} — controleer sleutel of modelnaam`,
                              });
                            }
                          } catch (err) {
                            setAiTestStatus({
                              ok: false,
                              msg:
                                err instanceof Error
                                  ? err.message
                                  : "Verbinding mislukt",
                            });
                          } finally {
                            setTestingAi(false);
                          }
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-semibold transition"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
                        <span>
                          {testingAi
                            ? language === "nl"
                              ? "Testen..."
                              : "Testing..."
                            : language === "nl"
                            ? "Test verbinding"
                            : "Test connection"}
                        </span>
                      </button>

                      {aiTestStatus && (
                        <span
                          className={`text-xs font-medium ${
                            aiTestStatus.ok ? "text-[#089981]" : "text-[#f23645]"
                          }`}
                        >
                          {aiTestStatus.msg}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* CHARTS */}
            {activeSection === "charts" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold">{t.secCharts}</h2>
                  <p className="text-xs text-[var(--oc-muted)] mt-1">
                    {t.chartsSubtitle}
                  </p>
                </div>

                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 space-y-3">
                  <div className="text-xs font-medium text-[var(--oc-muted)]">
                    {t.activeLayout}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(
                      [
                        { id: "1", label: t.layout1 },
                        { id: "2h", label: t.layout2h },
                        { id: "2v", label: t.layout2v },
                        { id: "4", label: t.layout4 },
                      ] as const
                    ).map((l) => (
                      <button
                        key={l.id}
                        onClick={() => {
                          setLayout(l.id);
                          triggerSaved();
                        }}
                        className={`px-3 py-2.5 rounded-2xl border text-xs font-medium transition ${
                          layout === l.id
                            ? "bg-[var(--oc-accent)] border-[var(--oc-accent)] text-[var(--oc-accent-fg)]"
                            : "bg-[var(--oc-bg)] border-[var(--oc-border)] text-[var(--oc-muted)] hover:text-[var(--oc-text)]"
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* DATA & ALERTS */}
            {activeSection === "data" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold">{t.secData}</h2>
                  <p className="text-xs text-[var(--oc-muted)] mt-1">
                    {t.dataSubtitle}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5">
                    <div className="text-xs text-[var(--oc-muted)]">
                      {t.watchlistItems}
                    </div>
                    <div className="text-2xl font-mono font-semibold mt-1">
                      {watchlist.length}
                    </div>
                  </div>
                  <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-[var(--oc-muted)]">
                        {t.configuredAlerts}
                      </div>
                      <div className="text-2xl font-mono font-semibold mt-1">
                        {alerts.length}
                      </div>
                    </div>
                    <Bell className="w-5 h-5 text-[#089981]" />
                  </div>
                </div>

                <div className="rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium">{t.resetTitle}</div>
                    <div className="text-xs text-[var(--oc-muted)] mt-0.5">
                      {t.resetDesc}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      localStorage.clear();
                      window.location.reload();
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f23645]/15 hover:bg-[#f23645]/25 border border-[#f23645]/30 text-[#f23645] text-xs font-medium transition shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.reset}</span>
                  </button>
                </div>
              </div>
            )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};
