import React from "react";
import { X } from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";

export const SettingsModal: React.FC = () => {
  const { showSettingsModal, setShowSettingsModal, aiSettings, updateAISettings } =
    useTerminalStore();

  if (!showSettingsModal) return null;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="w-full max-w-md bg-[#131722] border border-[#2a2e39] rounded-lg shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a2e39]">
          <h2 className="text-sm font-semibold text-white">
            OmniChart Instellingen & AI Engine
          </h2>
          <button
            onClick={() => setShowSettingsModal(false)}
            className="text-[#787b86] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div>
            <label className="block text-[#787b86] mb-1.5 font-medium">
              AI Analyse Modus
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => updateAISettings({ provider: "local" })}
                className={`p-2.5 rounded border text-left transition ${
                  aiSettings.provider === "local"
                    ? "border-[#2962ff] bg-[#2962ff]/15 text-white"
                    : "border-[#2a2e39] bg-[#1e222d] text-[#787b86]"
                }`}
              >
                <div className="font-semibold">Lokale Engine (Gratis)</div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Instant patroonherkenning & S/R zonder API key
                </div>
              </button>
              <button
                onClick={() => updateAISettings({ provider: "openai-compatible" })}
                className={`p-2.5 rounded border text-left transition ${
                  aiSettings.provider === "openai-compatible"
                    ? "border-[#2962ff] bg-[#2962ff]/15 text-white"
                    : "border-[#2a2e39] bg-[#1e222d] text-[#787b86]"
                }`}
              >
                <div className="font-semibold">Externe LLM / Ollama</div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  OpenAI, Groq, OpenRouter of lokaal Ollama
                </div>
              </button>
            </div>
          </div>

          {aiSettings.provider === "openai-compatible" && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-[#787b86] mb-1">
                  API Base URL (bijv. https://api.openai.com/v1 of http://localhost:11434/v1)
                </label>
                <input
                  type="text"
                  value={aiSettings.apiUrl}
                  onChange={(e) => updateAISettings({ apiUrl: e.target.value })}
                  className="w-full bg-[#0b0e14] border border-[#2a2e39] rounded px-2.5 py-1.5 text-white font-mono outline-none focus:border-[#2962ff]"
                />
              </div>

              <div>
                <label className="block text-[#787b86] mb-1">
                  Model naam (bijv. gpt-4o-mini, llama3.1)
                </label>
                <input
                  type="text"
                  value={aiSettings.model}
                  onChange={(e) => updateAISettings({ model: e.target.value })}
                  className="w-full bg-[#0b0e14] border border-[#2a2e39] rounded px-2.5 py-1.5 text-white font-mono outline-none focus:border-[#2962ff]"
                />
              </div>

              <div>
                <label className="block text-[#787b86] mb-1">
                  API Key (optioneel voor lokaal Ollama)
                </label>
                <input
                  type="password"
                  value={aiSettings.apiKey}
                  onChange={(e) => updateAISettings({ apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="w-full bg-[#0b0e14] border border-[#2a2e39] rounded px-2.5 py-1.5 text-white font-mono outline-none focus:border-[#2962ff]"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#2a2e39] flex justify-end">
            <button
              onClick={() => setShowSettingsModal(false)}
              className="px-4 py-1.5 rounded bg-[#2962ff] hover:bg-[#1e53e5] text-white font-medium transition"
            >
              Opslaan & Sluiten
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
