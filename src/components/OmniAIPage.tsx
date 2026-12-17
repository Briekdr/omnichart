import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Briefcase,
  MessageSquare,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useTerminalStore } from "../store/useTerminalStore";
import {
  CompanyFinancials,
  CompanyInsights,
  CompanyOverview,
  fetchCandles,
  fetchCompanyFinancials,
  fetchCompanyInsights,
  fetchCompanyOverview,
  fetchNews,
  fetchSentiment,
  fetchWatchlistQuotes,
  searchSymbols,
} from "../services/marketData";
import { analyzeChartLocally } from "../utils/aiAnalyzer";
import { computeOmniScore, getBenchmarkForSymbol } from "../utils/omniScore";
import { OmniAILogo } from "./OmniChartLogo";

interface TickerCardData {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  currency: string;
  bias: string;
  score: number;
  rsi?: number | null;
  targetMean?: number | null;
}

interface OmniChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  tickers?: TickerCardData[];
}

interface OmniChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: OmniChatMessage[];
}

const STORAGE_KEY = "omnichart_omni_ai_chats";

function loadChats(): OmniChatSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveChats(chats: OmniChatSession[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, 25)));
  } catch {
    // ignore quota errors
  }
}

function fmtMoney(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const abs = Math.abs(val);
  if (abs >= 1e12) return `${(val / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  return val.toFixed(2);
}

const NON_TICKER_WORDS = new Set([
  "USD", "EUR", "GBP", "CAD", "CHF", "JPY", "CNY", "INR", "AUD",
  "RSI", "EMA", "SMA", "MACD", "VWAP", "EPS", "PE", "PER", "PEG",
  "YOY", "QOQ", "MOM", "FY", "CEO", "CFO", "COO", "CTO", "IPO", "ETF",
  "GDP", "CPI", "PPI", "NFP", "FOMC", "ECB", "FED", "AI", "ML",
  "US", "USA", "EU", "UK", "NL", "BE", "DE", "FR", "PBC", "INC", "CORP", "NV", "SA",
  "BUY", "SELL", "HOLD", "ALL", "ROE", "ROA", "FCF", "EBIT", "EBITDA", "P", "E", "VS",
  "1M", "5M", "15M", "30M", "1H", "4H", "1D", "1W", "3M", "6M", "1Y", "5Y", "YTD", "MAX",
  "Q1", "Q2", "Q3", "Q4", "H1", "H2"
]);

function linkifyCompanies(
  text: string,
  onOpenCompany: (sym: string, name?: string) => void,
  keyPrefix: string
): React.ReactNode[] {
  // Matches optional "Company Name (TICKER)" or standalone "(TICKER)"
  const regex = /(?:([A-ZÀ-ÿ][A-Za-zÀ-ÿ0-9&'.,\- ]{1,38}?)\s+)?\(([A-Z0-9]{1,6}(?:\.[A-Z]{1,3}|-USD)?)\)/g;
  const out: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = regex.exec(text)) !== null) {
    const full = match[0];
    const companyName = match[1]?.trim();
    const ticker = match[2].trim();
    const baseTicker = ticker.split(".")[0];

    if (
      NON_TICKER_WORDS.has(ticker) ||
      (NON_TICKER_WORDS.has(baseTicker) && !ticker.includes(".")) ||
      (/^\d+[A-Z]+$/.test(ticker) && !ticker.includes("."))
    ) {
      continue;
    }

    if (match.index > lastIdx) {
      out.push(
        <React.Fragment key={`${keyPrefix}-t-${k++}`}>
          {text.slice(lastIdx, match.index)}
        </React.Fragment>
      );
    }

    const label = companyName ? `${companyName} (${ticker})` : `(${ticker})`;
    const normalizedSym =
      ticker.endsWith(".A") || ticker.endsWith(".B")
        ? ticker.slice(0, -2) + "-" + ticker.slice(-1)
        : ticker;
    out.push(
      <button
        key={`${keyPrefix}-b-${k++}`}
        type="button"
        onClick={() => onOpenCompany(normalizedSym, companyName || normalizedSym)}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-lg bg-[var(--oc-elevated)] hover:bg-[var(--oc-accent)]/15 border border-[var(--oc-border)] hover:border-[var(--oc-accent)]/50 text-[var(--oc-text)] hover:text-[var(--oc-accent)] font-medium transition cursor-pointer align-baseline"
      >
        <span>{label}</span>
        <ArrowRight className="w-3 h-3 opacity-70" />
      </button>
    );

    lastIdx = match.index + full.length;
  }

  if (lastIdx < text.length) {
    out.push(
      <React.Fragment key={`${keyPrefix}-e-${k++}`}>
        {text.slice(lastIdx)}
      </React.Fragment>
    );
  }
  return out.length > 0 ? out : [text];
}

function renderInlineMarkdown(
  text: string,
  onOpenCompany: (sym: string, name?: string) => void
): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--oc-text)]">
          {linkifyCompanies(tok.slice(2, -2), onOpenCompany, `b-${i}`)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={i} className="italic text-[var(--oc-text)]/90">
          {linkifyCompanies(tok.slice(1, -1), onOpenCompany, `i-${i}`)}
        </em>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded-md bg-[var(--oc-elevated)] border border-[var(--oc-border)] font-mono text-xs text-[var(--oc-accent)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return (
      <React.Fragment key={i}>
        {linkifyCompanies(tok, onOpenCompany, `p-${i}`)}
      </React.Fragment>
    );
  });
}

function renderFormattedMessage(
  content: string,
  onOpenCompany: (sym: string, name?: string) => void
): React.ReactNode {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, i) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={i} className="h-1.5" />;
        }
        if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
          return (
            <hr
              key={i}
              className="border-t border-[var(--oc-border)] my-3"
            />
          );
        }
        const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const title = headingMatch[2];
          return (
            <div
              key={i}
              className={
                level <= 2
                  ? "text-base font-bold text-[var(--oc-text)] pt-2 pb-0.5 tracking-tight"
                  : level === 3
                  ? "text-[15px] font-bold text-[var(--oc-text)] pt-2 pb-0.5"
                  : "text-sm font-semibold text-[var(--oc-accent)] pt-2"
              }
            >
              {renderInlineMarkdown(title, onOpenCompany)}
            </div>
          );
        }
        const bulletMatch = line.match(/^(?:[-*•])\s+(.+)$/);
        if (bulletMatch) {
          const indent = rawLine.search(/\S/);
          const isNested = indent >= 2;
          return (
            <div
              key={i}
              className={`flex items-start gap-2.5 leading-relaxed ${
                isNested ? "pl-5 text-[13px] text-[var(--oc-muted)]" : ""
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${
                  isNested ? "bg-[var(--oc-muted)]" : "bg-[var(--oc-accent)]"
                }`}
              />
              <div className="flex-1 min-w-0">
                {renderInlineMarkdown(bulletMatch[1], onOpenCompany)}
              </div>
            </div>
          );
        }
        const numMatch = line.match(/^(\d+\.)\s+(.+)$/);
        if (numMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pt-1 font-medium">
              <span className="font-mono text-xs text-[var(--oc-accent)] mt-0.5 shrink-0">
                {numMatch[1]}
              </span>
              <div className="flex-1 min-w-0">
                {renderInlineMarkdown(numMatch[2], onOpenCompany)}
              </div>
            </div>
          );
        }
        return (
          <p key={i} className="leading-relaxed text-[var(--oc-text)]/90">
            {renderInlineMarkdown(line, onOpenCompany)}
          </p>
        );
      })}
    </div>
  );
}

const STOP_WORDS = new Set([
  "IK", "JE", "JIJ", "MIJ", "MIJN", "JOUW", "ONS", "ONZE", "WE", "WIJ", "ZE", "ZIJ",
  "VAN", "HET", "EEN", "EN", "OP", "IN", "TE", "MET", "VOOR", "NAAR", "UIT", "AAN",
  "OM", "WAT", "HOE", "WIE", "WAAR", "WAAROM", "WELK", "WELKE", "IS", "ZIJN", "WAS",
  "KAN", "KUN", "KUNNEN", "WIL", "MOET", "MAG", "ZOU", "GA", "GAAT", "GAAN",
  "DE", "DER", "NU", "DAN", "AL", "NOG", "OOK", "MAAR", "ALS", "OF", "DUS", "TOCH",
  "DEZE", "DIE", "DAT", "DIT", "HIER", "DAAR", "ALLES", "ALLE", "IETS", "NIETS",
  "VIND", "VINDT", "DENK", "GEEF", "OVER", "GOED", "SLECHT", "BETER", "BESTE",
  "ZIT", "STAAT", "DOEN", "MAKEN", "KIJK", "KIJKEN", "ZIE", "ZIEN", "HEB", "HEEFT",
  "HALLO", "HELLO", "HEY", "HI", "HELP", "PLEASE", "BEDANKT", "DANKJE", "THANKS",
  "AI", "EPS", "RSI", "EMA", "MACD", "YTD", "EUR", "USD", "BUY", "SELL", "HOLD",
  "TOP", "MIN", "MAX", "THE", "AND", "FOR", "HOW", "WHY", "ARE", "YOU", "MY", "YOUR",
  "ALL", "ANY", "NOT", "THIS", "THAT", "WITH", "FROM", "ABOUT", "WHAT", "WHICH",
  "PORTFOLIO", "PORTIFOLIO", "PORTEFEUILLE", "POSITIES", "POSITIONS", "HOLDINGS",
  "WATCHLIST", "ANALYSEER", "ANALYZE", "VERGELIJK", "COMPARE", "BEOORDEEL", "REVIEW",
  "RISICO", "RISK", "MARKT", "MARKET", "KOERSDOEL", "TARGET", "VANDAAG", "TODAY",
  "AANDEEL", "AANDELEN", "STOCK", "STOCKS", "CRYPTO", "KOERS", "PRIJS", "WINST",
  "VERLIES", "CIJFERS", "NIEUWS", "NEWS", "ADVIES", "TIPS", "SPREIDING", "RENDEMENT",
]);

export const OmniAIPage: React.FC = () => {
  const {
    language,
    aiSettings,
    portfolio,
    watchlist,
    closeOmniAI,
    openCompanyDashboard,
    openSettings,
  } = useTerminalStore();

  const isNl = language === "nl";
  const [closing, setClosing] = useState(false);

  const [chats, setChats] = useState<OmniChatSession[]>(loadChats);
  const [activeChatId, setActiveChatId] = useState<string | null>(
    () => loadChats()[0]?.id ?? null
  );
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [thinkingStep, setThinkingStep] = useState(0);
  const [justSent, setJustSent] = useState(false);
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [includePortfolio, setIncludePortfolio] = useState(true);
  const [attachedSymbols, setAttachedSymbols] = useState<string[]>([]);
  const [attachQuery, setAttachQuery] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeChat = chats.find((c) => c.id === activeChatId) ?? null;

  useEffect(() => {
    saveChats(chats);
  }, [chats]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages.length, thinking]);

  useEffect(() => {
    if (!thinking) {
      setThinkingStep(0);
      return;
    }
    setThinkingStep(1);
    const t1 = window.setTimeout(() => setThinkingStep(2), 650);
    const t2 = window.setTimeout(() => setThinkingStep(3), 1500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [thinking]);

  const commitRename = (id: string) => {
    const clean = renameValue.trim();
    if (clean) {
      setChats((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: clean } : c))
      );
    }
    setRenamingChatId(null);
  };

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(closeOmniAI, 350);
  };

  const createNewChat = () => {
    setActiveChatId(null);
    setInput("");
    window.setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const deleteChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (activeChatId === id) {
      setActiveChatId(null);
    }
  };

  const detectTickersInPrompt = async (
    prompt: string,
    isPortfolioQuestion: boolean
  ): Promise<string[]> => {
    const found = new Set<string>(attachedSymbols);

    // 1. Direct explicit tickers like NVDA, SYENS.BR, BTCUSDT, ^BFX, EURUSD=X
    const tickerMatches =
      prompt.match(/\b[A-Z]{2,6}(?:\.[A-Z]{1,3}|USDT|USDC|=X|=F)?\b/g) || [];
    for (const m of tickerMatches) {
      if (!STOP_WORDS.has(m)) {
        found.add(m);
      }
    }

    // 2. If it's a portfolio question and no external ticker was named, use the user's real portfolio holdings!
    if (found.size === 0 && isPortfolioQuestion && portfolio.length > 0) {
      for (const h of portfolio.slice(0, 4)) {
        found.add(h.symbol.toUpperCase());
      }
      return Array.from(found);
    }

    // 3. Otherwise search only non-stopword terms (>= 4 chars) and require a strong name/symbol match
    if (found.size === 0 && !isPortfolioQuestion) {
      const words = prompt
        .replace(/[^\w\s.-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w.toUpperCase()));
      for (const word of words.slice(0, 2)) {
        const res = await searchSymbols(word).catch(() => []);
        const wLower = word.toLowerCase();
        const hit = res.find(
          (r) =>
            r.symbol.toLowerCase().startsWith(wLower) ||
            r.name.toLowerCase().includes(wLower)
        );
        if (hit) {
          found.add(hit.symbol.toUpperCase());
          if (found.size >= 2) break;
        }
      }
    }

    return Array.from(found).slice(0, 4);
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || thinking) return;

    const now = Date.now();
    const userMsg: OmniChatMessage = {
      id: `msg-${now}-u`,
      role: "user",
      content: text,
      timestamp: now,
    };

    let targetId = activeChatId;
    if (!targetId) {
      targetId = `chat-${now}`;
      const newSession: OmniChatSession = {
        id: targetId,
        title: text.slice(0, 42) + (text.length > 42 ? "..." : ""),
        updatedAt: now,
        messages: [userMsg],
      };
      setChats((prev) => [newSession, ...prev]);
      setActiveChatId(targetId);
    } else {
      setChats((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? { ...c, updatedAt: now, messages: [...c.messages, userMsg] }
            : c
        )
      );
    }

    if (!rawText) setInput("");
    setJustSent(true);
    window.setTimeout(() => setJustSent(false), 380);
    setThinking(true);

    try {
      const lowerPrompt = text.toLowerCase();
      const isPortfolioQuestion =
        lowerPrompt.includes("portfolio") ||
        lowerPrompt.includes("portifolio") ||
        lowerPrompt.includes("portefeuille") ||
        lowerPrompt.includes("posities") ||
        lowerPrompt.includes("bezittingen");
      const syms = await detectTickersInPrompt(text, isPortfolioQuestion);
      const wantsPortfolio =
        includePortfolio &&
        (isPortfolioQuestion ||
          lowerPrompt.includes("risico") ||
          syms.length === 0);

      const isOmniScoreQuestion =
        lowerPrompt.includes("omni score") ||
        lowerPrompt.includes("omni ai score") ||
        lowerPrompt.includes("strong buy") ||
        lowerPrompt.includes("10/10") ||
        lowerPrompt.includes("9/10") ||
        lowerPrompt.includes("8/10") ||
        lowerPrompt.includes("koopwaardig") ||
        lowerPrompt.includes("beste aandel") ||
        lowerPrompt.includes("top aandel") ||
        lowerPrompt.includes("best stock") ||
        lowerPrompt.includes("top stock");

      // Fetch benchmark candles for accurate Omni Score computation
      const [sp500Candles, stoxxCandles] = await Promise.all([
        fetchCandles("^GSPC", "1d").catch(() => []),
        fetchCandles("^STOXX", "1d").catch(() => []),
      ]);
      const benchMap = {
        "^GSPC": sp500Candles,
        "^STOXX": stoxxCandles,
      };

      // Gather live data in parallel for explicitly detected tickers
      const tickerBundles = await Promise.all(
        syms.map(async (sym) => {
          const [overview, candles, insights, financials, news] =
            await Promise.all([
              fetchCompanyOverview(sym).catch(() => null),
              fetchCandles(sym, "1d").catch(() => []),
              fetchCompanyInsights(sym).catch(() => null),
              fetchCompanyFinancials(sym).catch(() => null),
              fetchNews(sym).catch(() => []),
            ]);
          const tech = analyzeChartLocally(sym, "1d", candles);
          const benchSym = getBenchmarkForSymbol(sym).symbol as "^GSPC" | "^STOXX";
          const omni = computeOmniScore({
            symbol: sym,
            candles,
            benchmarkCandles: benchMap[benchSym] ?? [],
            insights,
            overview,
            financials,
            news,
            language: isNl ? "nl" : "en",
          });
          return { sym, overview, candles, insights, financials, news, tech, omni };
        })
      );

      // If user asks for top Omni Score / Strong Buy stocks, scan a live universe of US/EU stocks + user holdings
      const scannedScores: Array<{
        sym: string;
        name: string;
        price: number;
        currency: string;
        omni: ReturnType<typeof computeOmniScore>;
      }> = [];
      if (isOmniScoreQuestion) {
        const universe = Array.from(
          new Set([
            ...watchlist.map((w) => w.symbol.toUpperCase()),
            ...portfolio.map((p) => p.symbol.toUpperCase()),
            "NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "LLY", "AVGO",
            "JPM", "V", "ASML.AS", "AD.AS", "SAP.DE", "MC.PA", "TTE.PA", "NOVO-B.CO",
          ])
        ).slice(0, 18);

        const scanRes = await Promise.all(
          universe.map(async (sym) => {
            const [ov, candles, ins] = await Promise.all([
              fetchCompanyOverview(sym).catch(() => null),
              fetchCandles(sym, "1d").catch(() => []),
              fetchCompanyInsights(sym).catch(() => null),
            ]);
            if (candles.length < 25) return null;
            const benchSym = getBenchmarkForSymbol(sym).symbol as "^GSPC" | "^STOXX";
            const omni = computeOmniScore({
              symbol: sym,
              candles,
              benchmarkCandles: benchMap[benchSym] ?? [],
              insights: ins,
              overview: ov,
              language: isNl ? "nl" : "en",
            });
            return {
              sym,
              name: ov?.name || sym,
              price: ov?.price || candles[candles.length - 1]?.close || 0,
              currency: ov?.currency || "USD",
              omni,
            };
          })
        );
        for (const item of scanRes) {
          if (item) scannedScores.push(item);
        }
        scannedScores.sort((a, b) => b.omni.rawScore - a.omni.rawScore);
      }

      const [sentiment, portQuotes] = await Promise.all([
        fetchSentiment().catch(() => null),
        wantsPortfolio && portfolio.length > 0
          ? fetchWatchlistQuotes(portfolio.map((p) => p.symbol)).catch(() => [])
          : Promise.resolve([]),
      ]);

      const tickerCards: TickerCardData[] = tickerBundles
        .filter((b) => b.overview || b.candles.length > 0)
        .map((b) => ({
          symbol: b.sym,
          name: b.overview?.name || b.sym,
          price:
            b.overview?.price ||
            b.candles[b.candles.length - 1]?.close ||
            0,
          changePercent: b.overview?.change_percent ?? 0,
          currency: b.overview?.currency || "USD",
          bias: b.tech.bias,
          score: b.tech.score,
          rsi: b.tech.metrics.rsi14,
          targetMean: b.insights?.target_mean ?? null,
        }));

      let replyText = "";

      // If user configured an external LLM API key in Settings, feed ALL live OmniChart data into it!
      if (aiSettings.provider !== "local" && aiSettings.apiKey.trim()) {
        const contextLines: string[] = [
          "Je bent Omni AI, de persoonlijke financiële analist van OmniChart. Antwoord ALTIJD in exact dezelfde taal waarin de gebruiker zijn vraag schrijft (Nederlands als de vraag Nederlands is, Engels als de vraag Engels is, etc.), tenzij de gebruiker expliciet vraagt om in een andere taal te antwoorden. Gebruik NOOIT emoji's in je antwoorden. Vermeld bij elk bedrijf dat je noemt altijd de exacte ticker tussen haakjes, zoals Ahold Delhaize (AD.AS) of NVIDIA (NVDA). Geef helder gestructureerde antwoorden met concrete cijfers. CRUCIAAL: Verzin NOOIT zelf een Omni Score, RSI, EMA, koersdoel of advies! Gebruik UITSLUITEND de exacte Omni Score- en marktcijfers uit de meegegeven LIVE DATA hieronder. Als geen enkel aandeel in de live scan 10/10 haalt, meld dat eerlijk en presenteer de hoogst scorende aandelen met hun echte berekende Omni Score.",
        ];

        for (const b of tickerBundles) {
          const ov: CompanyOverview | null = b.overview;
          const ins: CompanyInsights | null = b.insights;
          const fin: CompanyFinancials | null = b.financials;
          const os = b.omni;
          contextLines.push(
            `\n--- LIVE DATA ${b.sym} (${ov?.name || b.sym}) ---`,
            `Omni Score: ${os.score}/10 (${os.ratingLabel}) | Tech=${os.subScores.technical}/10, Fund=${os.subScores.fundamental}/10, Sent=${os.subScores.sentiment}/10, Stab=${os.subScores.risk}/10 | Benchmark=${os.benchmarkLabel} (${os.benchmarkAlpha3m !== null ? `${os.benchmarkAlpha3m >= 0 ? "+" : ""}${os.benchmarkAlpha3m.toFixed(1)}% 3M` : "n/a"}) | Win-rate=${os.historicalWinRate ? `${os.historicalWinRate.winRatePct}% (${os.historicalWinRate.wins}/${os.historicalWinRate.samples})` : "n/a"}`,
            `Koers: ${ov?.price ?? "n/a"} ${ov?.currency ?? ""} (${
              ov ? `${ov.change_percent.toFixed(2)}%` : "n/a"
            } vandaag)`,
            `Technisch (1D): Bias=${b.tech.bias} (${b.tech.score}), RSI14=${
              b.tech.metrics.rsi14?.toFixed(1) ?? "n/a"
            }, EMA20=${b.tech.metrics.ema20?.toFixed(2) ?? "n/a"}, Support=${
              b.tech.supportLevels[0]?.toFixed(2) ?? "n/a"
            }, Resistance=${b.tech.resistanceLevels[0]?.toFixed(2) ?? "n/a"}`,
            ins
              ? `Waardering: MCap=${fmtMoney(ins.market_cap)}, TrailingPE=${
                  ins.trailing_pe?.toFixed(1) ?? "n/a"
                }, FwdPE=${ins.forward_pe?.toFixed(1) ?? "n/a"}, Koersdoel=${
                  ins.target_mean?.toFixed(2) ?? "n/a"
                } (Laag ${ins.target_low?.toFixed(2) ?? "n/a"} - Hoog ${
                  ins.target_high?.toFixed(2) ?? "n/a"
                }), Advies=${ins.recommendation_key} (${ins.strong_buy + ins.buy} Buy / ${ins.hold} Hold / ${ins.sell + ins.strong_sell} Sell), NextEarnings=${
                  ins.next_earnings_date ?? "n/a"
                }`
              : "",
            fin && fin.eps_quarterly.length > 0
              ? `Laatste EPS: ${fin.eps_quarterly
                  .slice(-3)
                  .map(
                    (e) =>
                      `${e.label}: actual ${e.actual ?? "?"} vs est ${
                        e.estimate ?? "?"
                      }`
                  )
                  .join(" | ")}`
              : "",
            b.news.length > 0
              ? `Recent nieuws: ${b.news
                  .slice(0, 3)
                  .map((n) => n.title)
                  .join(" ; ")}`
              : ""
          );
        }

        if (wantsPortfolio && portfolio.length > 0) {
          const pMap = new Map(
            portQuotes.map((q) => [q.symbol.toUpperCase(), q])
          );
          const portDesc = portfolio
            .map((h) => {
              const q = pMap.get(h.symbol.toUpperCase());
              const px = q?.price ?? h.avgPrice;
              return `${h.symbol}: ${h.quantity}x @ avg ${h.avgPrice} (nu ${px.toFixed(
                2
              )}, dag ${q ? `${q.changePercent.toFixed(2)}%` : "0%"})`;
            })
            .join("; ");
          contextLines.push(`\n--- GEBRUIKER PORTFOLIO ---\n${portDesc}`);
        }

        if (scannedScores.length > 0) {
          const scanLines = scannedScores
            .slice(0, 12)
            .map(
              (s, i) =>
                `${i + 1}. ${s.name} (${s.sym}): Omni Score ${s.omni.score}/10 (${s.omni.ratingLabel}) [Tech=${s.omni.subScores.technical}, Fund=${s.omni.subScores.fundamental}, Sent=${s.omni.subScores.sentiment}, Stab=${s.omni.subScores.risk}] | Koers=${s.price.toFixed(2)} ${s.currency}${s.omni.historicalWinRate ? ` | 3M Win-rate=${s.omni.historicalWinRate.winRatePct}%` : ""}`
            )
            .join("\n");
          contextLines.push(
            `\n--- LIVE OMNI SCORE MARKET SCAN (GESORTEERD HOOG -> LAAG) ---\n${scanLines}`
          );
        }

        if (sentiment) {
          contextLines.push(
            `\nMarktsentiment (Fear & Greed): ${sentiment.value}/100 (${sentiment.classification})`
          );
        }

        const endpoint = aiSettings.apiUrl.replace(/\/$/, "");
        const url = endpoint.endsWith("/chat/completions")
          ? endpoint
          : `${endpoint}/chat/completions`;
        const resp = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${aiSettings.apiKey.trim()}`,
          },
          body: JSON.stringify({
            model: aiSettings.model || "gpt-4o-mini",
            messages: [
              { role: "system", content: contextLines.join("\n") },
              ...(activeChat?.messages.slice(-6).map((m) => ({
                role: m.role,
                content: m.content,
              })) ?? []),
              { role: "user", content: text },
            ],
            temperature: 0.35,
          }),
        });
        if (!resp.ok) {
          throw new Error(`AI API fout (${resp.status})`);
        }
        const data = await resp.json();
        replyText =
          data?.choices?.[0]?.message?.content ??
          "Geen antwoord ontvangen van externe AI.";
      } else {
        // Built-in Omni AI Local Engine using ALL live OmniChart data
        const sections: string[] = [];

        for (const b of tickerBundles) {
          const ov = b.overview;
          const ins = b.insights;
          const fin = b.financials;
          const px = ov?.price || b.candles[b.candles.length - 1]?.close || 0;
          const chg = ov?.change_percent ?? 0;

          const lines: string[] = [];
          lines.push(
            `### ${ov?.name || b.sym} (${b.sym}) — ${px.toFixed(2)} ${
              ov?.currency || ""
            } (${chg >= 0 ? "+" : ""}${chg.toFixed(2)}% vandaag)`
          );
          lines.push(
            `• **Technisch beeld (1D)**: ${b.tech.bias} (score ${
              b.tech.score > 0 ? "+" : ""
            }${b.tech.score}). ${b.tech.summary}`
          );

          if (ins) {
            const buyCnt = ins.strong_buy + ins.buy;
            const sellCnt = ins.sell + ins.strong_sell;
            const upside =
              ins.target_mean && px > 0
                ? ((ins.target_mean - px) / px) * 100
                : null;
            lines.push(
              `• **Waardering & Analisten**: Market Cap ${fmtMoney(
                ins.market_cap
              )} ${ins.currency}${
                ins.trailing_pe ? ` • P/E ${ins.trailing_pe.toFixed(1)}x` : ""
              }${
                ins.forward_pe
                  ? ` (Fwd ${ins.forward_pe.toFixed(1)}x)`
                  : ""
              }${
                ins.target_mean
                  ? ` • Gem. koersdoel ${ins.target_mean.toFixed(2)}${
                      upside !== null
                        ? ` (${upside >= 0 ? "+" : ""}${upside.toFixed(1)}%)`
                        : ""
                    }`
                  : ""
              }${
                buyCnt + ins.hold + sellCnt > 0
                  ? ` • ${buyCnt} Buy / ${ins.hold} Hold / ${sellCnt} Sell`
                  : ""
              }.`
            );

            if (ins.insiders.length > 0) {
              const latest = ins.insiders[0];
              lines.push(
                `• **Laatste insider-activiteit**: ${latest.name} (${
                  latest.relation
                }) — ${latest.is_buy ? "Koop" : "Verkoop"}${
                  latest.value ? ` t.w.v. ${fmtMoney(latest.value)}` : ""
                } (${latest.date}).`
              );
            }
          }

          if (fin && fin.eps_quarterly.length > 0) {
            const lastRep = [...fin.eps_quarterly]
              .reverse()
              .find((e) => e.actual !== null);
            if (lastRep && lastRep.actual !== null) {
              const beat =
                lastRep.estimate !== null && lastRep.actual >= lastRep.estimate;
              lines.push(
                `• **Laatste kwartaal (${lastRep.label})**: EPS ${lastRep.actual.toFixed(
                  2
                )}${
                  lastRep.estimate !== null
                    ? ` vs verwacht ${lastRep.estimate.toFixed(2)} (${
                        beat ? "Beat" : "Miss"
                      })`
                    : ""
                }.`
              );
            }
          }

          if (b.news.length > 0) {
            lines.push(`• **Meest recente kop**: "${b.news[0].title}" (${b.news[0].source})`);
          }

          sections.push(lines.join("\n"));
        }

        if (wantsPortfolio) {
          if (portfolio.length === 0) {
            sections.push(
              isNl
                ? "### Jouw Portfolio\nJe hebt nog geen posities in je portfolio staan. Voeg er een paar toe via het **Portfolio**-scherm om een live risico- en rendementsanalyse te krijgen."
                : "### Your Portfolio\nYou have no holdings yet. Add positions in **Portfolio** to get a live risk & return breakdown."
            );
          } else {
            const pMap = new Map(
              portQuotes.map((q) => [q.symbol.toUpperCase(), q])
            );
            let totalNow = 0;
            let totalCost = 0;
            const rows: Array<{ sym: string; val: number; pnlPct: number; chg: number }> = [];
            for (const h of portfolio) {
              const q = pMap.get(h.symbol.toUpperCase());
              const px = q?.price ?? h.avgPrice;
              const val = px * h.quantity;
              const cost = h.avgPrice * h.quantity;
              totalNow += val;
              totalCost += cost;
              rows.push({
                sym: h.symbol,
                val,
                pnlPct: cost > 0 ? ((val - cost) / cost) * 100 : 0,
                chg: q?.changePercent ?? 0,
              });
            }
            rows.sort((a, b) => b.val - a.val);
            const top = rows[0];
            const topWeight = totalNow > 0 ? (top.val / totalNow) * 100 : 0;
            const totalPnlPct =
              totalCost > 0 ? ((totalNow - totalCost) / totalCost) * 100 : 0;

            sections.push(
              [
                `### ${isNl ? "Portfolio-analyse" : "Portfolio Analysis"} (${portfolio.length} posities)`,
                `• **Totaal rendement**: ${
                  totalPnlPct >= 0 ? "+" : ""
                }${totalPnlPct.toFixed(2)}% op je inleg.`,
                `• **Grootste positie**: **${top.sym}** (${topWeight.toFixed(
                  1
                )}% weging, vandaag ${top.chg >= 0 ? "+" : ""}${top.chg.toFixed(
                  2
                )}%).${
                  topWeight > 45
                    ? isNl
                      ? " Let op: sterke concentratie in één positie."
                      : " Note: high single-stock concentration."
                    : ""
                }`,
                `• **Overzicht**: ${rows
                  .map(
                    (r) =>
                      `${r.sym} (${((r.val / Math.max(1, totalNow)) * 100).toFixed(
                        0
                      )}%, totaal ${r.pnlPct >= 0 ? "+" : ""}${r.pnlPct.toFixed(
                        1
                      )}%)`
                  )
                  .join(" • ")}`,
              ].join("\n")
            );
          }
        }

        if (sentiment && (tickerBundles.length === 0 || lowerPrompt.includes("markt") || lowerPrompt.includes("sentiment"))) {
          sections.push(
            `### ${isNl ? "Marktsentiment" : "Market Sentiment"}\n• **Fear & Greed Index**: **${sentiment.value}/100** (${sentiment.classification}).`
          );
        }

        if (sections.length === 0) {
          sections.push(
            isNl
              ? `Ik sta klaar! Noem een bedrijf of ticker (bijv. **NVDA**, **ADYEN.AS**, **SYENS.BR**, **BTCUSDT**) of vraag naar je **Portfolio** of **Watchlist** (${watchlist.length} items).`
              : `Ready to help! Mention any company or ticker (e.g. **NVDA**, **AAPL**, **BTCUSDT**) or ask about your **Portfolio** or **Watchlist**.`
          );
        }

        replyText = sections.join("\n\n");
      }

      const aiMsg: OmniChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: "assistant",
        content: replyText,
        timestamp: Date.now(),
        tickers: tickerCards.length > 0 ? tickerCards : undefined,
      };

      setChats((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? { ...c, updatedAt: Date.now(), messages: [...c.messages, aiMsg] }
            : c
        )
      );
    } catch (err) {
      const errMsg: OmniChatMessage = {
        id: `msg-${Date.now()}-err`,
        role: "assistant",
        content: `Kon geen analyse voltooien: ${
          err instanceof Error ? err.message : String(err)
        }`,
        timestamp: Date.now(),
      };
      setChats((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? { ...c, updatedAt: Date.now(), messages: [...c.messages, errMsg] }
            : c
        )
      );
    } finally {
      setThinking(false);
    }
  };

  const quickPrompts = isNl
    ? [
        {
          title: "Volledige analyse NVDA",
          sub: "Koersdoelen, RSI, kwartaalcijfers & insiders",
          prompt: "Analyseer NVDA volledig (waardering, koersdoel, RSI & cijfers)",
        },
        {
          title: "Beoordeel mijn Portfolio",
          sub: "Spreiding, concentratierisico & dagwinnaars",
          prompt: "Beoordeel mijn portfolio op risico, spreiding en rendement",
        },
        {
          title: "Vergelijk AAPL vs MSFT",
          sub: "Technische bias, P/E & analistenadvies",
          prompt: "Vergelijk AAPL en MSFT op waardering en technisch beeld",
        },
        {
          title: "Marktsentiment & Syensqo",
          sub: "Fear & Greed Index + SYENS.BR update",
          prompt: "Wat is het marktsentiment vandaag en hoe staat SYENS.BR ervoor?",
        },
      ]
    : [
        {
          title: "Full NVDA Deep Dive",
          sub: "Targets, RSI, EPS & insider activity",
          prompt: "Analyze NVDA completely (valuation, price target, RSI & earnings)",
        },
        {
          title: "Review my Portfolio",
          sub: "Allocation, concentration risk & returns",
          prompt: "Review my portfolio risk, concentration and performance",
        },
        {
          title: "Compare AAPL vs MSFT",
          sub: "Technical bias, P/E & analyst consensus",
          prompt: "Compare AAPL and MSFT on valuation and technical structure",
        },
        {
          title: "Market Sentiment Today",
          sub: "Fear & Greed Index + overview",
          prompt: "What is the market sentiment today?",
        },
      ];

  return (
    <div
      className={`fixed inset-0 z-40 h-screen w-screen bg-[var(--oc-bg)] text-[var(--oc-text)] flex overflow-hidden ${
        closing ? "portfolio-screen-out" : "portfolio-screen-in"
      }`}
    >
      {/* Left Sidebar (Gemini-style Chat History & Live Context) */}
      <aside className="hidden md:flex w-72 shrink-0 bg-[var(--oc-surface)] border-r border-[var(--oc-border)] flex-col">
        <div className="h-20 px-5 border-b border-[var(--oc-border)] flex items-center justify-between">
          <button
            type="button"
            onClick={handleClose}
            className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-medium transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isNl ? "Terug" : "Back"}</span>
          </button>

          <button
            type="button"
            onClick={createNewChat}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] hover:opacity-90 text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isNl ? "Nieuwe chat" : "New chat"}</span>
          </button>
        </div>

        {/* Live Context Toggles */}
        <div className="p-4 border-b border-[var(--oc-border)] space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
            {isNl ? "Live Context" : "Live Context"}
          </div>
          <button
            type="button"
            onClick={() => setIncludePortfolio((v) => !v)}
            className={`w-full flex items-center justify-between px-3.5 py-2 rounded-2xl border text-xs transition ${
              includePortfolio
                ? "bg-[var(--oc-accent)]/15 border-[var(--oc-accent)]/40 text-[var(--oc-text)]"
                : "bg-[var(--oc-elevated)] border-[var(--oc-border)] text-[var(--oc-muted)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <Briefcase className="w-3.5 h-3.5 text-[var(--oc-accent)]" />
              <span>Portfolio ({portfolio.length})</span>
            </span>
            <span className="font-mono text-[10px]">
              {includePortfolio ? "AAN" : "UIT"}
            </span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = attachQuery.trim().toUpperCase();
              if (clean && !attachedSymbols.includes(clean)) {
                setAttachedSymbols((prev) => [...prev, clean].slice(0, 3));
              }
              setAttachQuery("");
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={attachQuery}
              onChange={(e) => setAttachQuery(e.target.value)}
              placeholder={isNl ? "+ Koppel ticker (bv. NVDA)" : "+ Attach ticker"}
              className="flex-1 min-w-0 bg-[var(--oc-elevated)] border border-[var(--oc-border)] focus:border-[var(--oc-accent)] rounded-full px-3 py-1.5 text-xs outline-none"
            />
          </form>

          {attachedSymbols.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {attachedSymbols.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() =>
                    setAttachedSymbols((prev) => prev.filter((s) => s !== sym))
                  }
                  className="px-2.5 py-0.5 rounded-full bg-[var(--oc-accent)]/15 border border-[var(--oc-accent)]/30 text-[11px] font-mono text-[var(--oc-accent)] hover:opacity-80"
                >
                  {sym} ×
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Chat History List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--oc-muted)]">
            {isNl ? "Recente gesprekken" : "Recent chats"}
          </div>
          {chats.length === 0 ? (
            <div className="px-3 py-6 text-xs text-[var(--oc-muted)] text-center">
              {isNl ? "Nog geen gesprekken" : "No chats yet"}
            </div>
          ) : (
            chats.map((chat) => {
              const isAct = chat.id === activeChatId;
              const isRenaming = renamingChatId === chat.id;
              return (
                <div
                  key={chat.id}
                  onClick={() => {
                    if (!isRenaming) setActiveChatId(chat.id);
                  }}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs cursor-pointer transition ${
                    isAct
                      ? "bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-[var(--oc-text)] font-medium"
                      : "hover:bg-[var(--oc-elevated)]/60 text-[var(--oc-muted)]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    {isRenaming ? (
                      <input
                        type="text"
                        autoFocus
                        value={renameValue}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => commitRename(chat.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitRename(chat.id);
                          } else if (e.key === "Escape") {
                            setRenamingChatId(null);
                          }
                        }}
                        className="w-full bg-[var(--oc-surface)] border border-[var(--oc-accent)] rounded-lg px-2 py-0.5 text-xs text-[var(--oc-text)] outline-none"
                      />
                    ) : (
                      <span className="truncate">{chat.title}</span>
                    )}
                  </div>

                  {!isRenaming && (
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenamingChatId(chat.id);
                          setRenameValue(chat.title);
                        }}
                        className="p-1 hover:text-[var(--oc-accent)] transition"
                        title={isNl ? "Naam wijzigen" : "Rename chat"}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => deleteChat(chat.id, e)}
                        className="p-1 hover:text-[#f23645] transition"
                        title={isNl ? "Verwijderen" : "Delete chat"}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Gemini-Style Chat Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-20 px-8 border-b border-[var(--oc-border)] bg-[var(--oc-surface)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="md:hidden flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--oc-elevated)] border border-[var(--oc-border)] text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <OmniAILogo size={34} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">Omni AI</h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--oc-accent)]/15 border border-[var(--oc-accent)]/30 text-[10px] font-mono font-semibold text-[var(--oc-accent)]">
                  <Sparkles className="w-2.5 h-2.5" />
                  {aiSettings.provider !== "local" && aiSettings.apiKey.trim()
                    ? aiSettings.model
                    : "Live Market Engine"}
                </span>
              </div>
              <div className="text-[11px] text-[var(--oc-muted)]">
                {isNl
                  ? "Realtime aandelen-, crypto-, cijfers- & portfolio-assistent"
                  : "Real-time equity, crypto, earnings & portfolio assistant"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openSettings()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--oc-elevated)] hover:opacity-90 border border-[var(--oc-border)] text-xs font-medium text-[var(--oc-muted)] hover:text-[var(--oc-text)] transition"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isNl ? "AI Model" : "AI Model"}
            </span>
          </button>
        </header>

        {/* Scrollable Messages / Empty Welcome */}
        <div className="flex-1 overflow-y-auto px-6 py-8">
          <div className="max-w-3xl mx-auto space-y-6">
            {!activeChat || activeChat.messages.length === 0 ? (
              <div className="pt-8 space-y-10">
                <div className="text-center space-y-3">
                  <div className="inline-flex p-3 rounded-3xl bg-[var(--oc-surface)] border border-[var(--oc-border)] shadow-lg mb-2">
                    <OmniAILogo size={48} />
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                    {isNl ? "Hallo, ik ben Omni AI" : "Hello, I'm Omni AI"}
                  </h2>
                  <p className="text-sm text-[var(--oc-muted)] max-w-lg mx-auto leading-relaxed">
                    {isNl
                      ? "Vraag alles over elk bedrijf, koersdoelen, kwartaalcijfers, insiders of je eigen portfolio — direct gevoed door actuele OmniChart-data."
                      : "Ask anything about any stock, analyst targets, quarterly earnings, insiders or your portfolio — powered by live OmniChart data."}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp.title}
                      type="button"
                      onClick={() => sendMessage(qp.prompt)}
                      className="group p-4 rounded-3xl bg-[var(--oc-surface)] hover:bg-[var(--oc-elevated)] border border-[var(--oc-border)] hover:border-[var(--oc-accent)]/50 text-left transition space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold group-hover:text-[var(--oc-accent)] transition">
                          {qp.title}
                        </span>
                        <Sparkles className="w-3.5 h-3.5 text-[var(--oc-accent)] opacity-70" />
                      </div>
                      <div className="text-xs text-[var(--oc-muted)]">
                        {qp.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {activeChat.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3.5 ${
                      msg.role === "user"
                        ? "justify-end chat-msg-user"
                        : "justify-start chat-msg-ai"
                    }`}
                  >
                    {msg.role === "assistant" && (
                      <OmniAILogo size={32} className="mt-1" />
                    )}

                    <div
                      className={`max-w-[85%] space-y-3 ${
                        msg.role === "user"
                          ? "px-5 py-3 rounded-3xl rounded-tr-lg bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] text-sm font-medium shadow"
                          : "px-6 py-4 rounded-3xl rounded-tl-lg bg-[var(--oc-surface)] border border-[var(--oc-border)] text-sm leading-relaxed"
                      }`}
                    >
                      {msg.role === "user" ? (
                        <div>{msg.content}</div>
                      ) : (
                        <>
                          {renderFormattedMessage(msg.content, (sym, name) =>
                            openCompanyDashboard(sym, name)
                          )}

                          {/* Embedded Live Ticker Cards */}
                          {msg.tickers && msg.tickers.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                              {msg.tickers.map((tk) => {
                                const pos = tk.changePercent >= 0;
                                return (
                                  <button
                                    key={tk.symbol}
                                    type="button"
                                    onClick={() =>
                                      openCompanyDashboard(tk.symbol, tk.name)
                                    }
                                    className="group p-3.5 rounded-2xl bg-[var(--oc-elevated)] border border-[var(--oc-border)] hover:border-[var(--oc-accent)]/60 text-left transition flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono font-bold text-xs">
                                          {tk.symbol}
                                        </span>
                                        <span
                                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                            tk.bias === "Bullish"
                                              ? "bg-[#089981]/15 text-[#089981]"
                                              : tk.bias === "Bearish"
                                              ? "bg-[#f23645]/15 text-[#f23645]"
                                              : "bg-[#eab308]/15 text-[#eab308]"
                                          }`}
                                        >
                                          {tk.bias}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-[var(--oc-muted)] truncate mt-0.5">
                                        {tk.name}
                                        {tk.rsi
                                          ? ` • RSI ${tk.rsi.toFixed(0)}`
                                          : ""}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      <div className="text-right font-mono">
                                        <div className="text-xs font-semibold">
                                          {tk.price.toFixed(2)} {tk.currency}
                                        </div>
                                        <div
                                          className={`text-[11px] flex items-center justify-end gap-0.5 ${
                                            pos
                                              ? "text-[#089981]"
                                              : "text-[#f23645]"
                                          }`}
                                        >
                                          {pos ? (
                                            <TrendingUp className="w-3 h-3" />
                                          ) : (
                                            <TrendingDown className="w-3 h-3" />
                                          )}
                                          {pos ? "+" : ""}
                                          {tk.changePercent.toFixed(2)}%
                                        </div>
                                      </div>
                                      <ArrowRight className="w-3.5 h-3.5 text-[var(--oc-muted)] group-hover:translate-x-0.5 transition" />
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}

                {thinking && (
                  <div className="flex gap-3.5 items-center chat-msg-ai">
                    <div className="shrink-0">
                      <OmniAILogo size={30} />
                    </div>
                    <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[var(--oc-surface)] border border-[var(--oc-border)] text-xs text-[var(--oc-muted)]">
                      <span className="w-3.5 h-3.5 rounded-full border-[1.5px] border-[var(--oc-muted)]/40 border-t-[var(--oc-text)] animate-spin shrink-0" />
                      <span className="text-[var(--oc-text)]/90">
                        {thinkingStep <= 1
                          ? isNl
                            ? "Marktdata & portfolio ophalen..."
                            : "Fetching market data..."
                          : thinkingStep === 2
                          ? isNl
                            ? "Indicatoren & waardering analyseren..."
                            : "Analyzing indicators & valuation..."
                          : isNl
                          ? "Antwoord opstellen..."
                          : "Writing response..."}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Floating Gemini-Style Input Composer */}
        <div className="px-6 pb-6 pt-2 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className={`max-w-3xl mx-auto rounded-3xl bg-[var(--oc-surface)] border p-3 flex items-end gap-3 transition-all duration-300 ${
              justSent
                ? "border-[var(--oc-accent)] shadow-[0_0_0_3px_rgba(41,98,255,0.18),0_16px_48px_rgba(0,0,0,0.45)] scale-[0.995]"
                : "border-[var(--oc-border)] focus-within:border-[var(--oc-accent)] shadow-[0_16px_48px_rgba(0,0,0,0.45)]"
            }`}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={
                isNl
                  ? "Vraag Omni AI over een aandeel, cijfers, of je portfolio..."
                  : "Ask Omni AI about any stock, earnings, or your portfolio..."
              }
              className="flex-1 bg-transparent px-3 py-2 text-sm text-[var(--oc-text)] placeholder-[var(--oc-muted)] outline-none resize-none max-h-36"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              className="w-10 h-10 rounded-full bg-[var(--oc-accent)] text-[var(--oc-accent-fg)] disabled:opacity-35 hover:opacity-90 flex items-center justify-center shrink-0 transition-all duration-200 active:scale-90 overflow-hidden"
            >
              <ArrowUp
                className={`w-4 h-4 transition-transform duration-300 ${
                  justSent ? "-translate-y-1.5 scale-90" : "translate-y-0"
                }`}
              />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
