import { fetchWatchlistQuotes } from "../services/marketData";

export interface FxRates {
  USD: number;
  GBP: number;
  CHF: number;
  DKK: number;
  SEK: number;
}

export const DEFAULT_FX_RATES: FxRates = {
  USD: 1.08,
  GBP: 0.85,
  CHF: 0.94,
  DKK: 7.46,
  SEK: 11.4,
};

export const FX_PAIRS = [
  "EURUSD=X",
  "EURGBP=X",
  "EURCHF=X",
  "EURDKK=X",
  "EURSEK=X",
];

export async function fetchLiveFxRates(): Promise<FxRates> {
  const quotes = await fetchWatchlistQuotes(FX_PAIRS).catch(() => []);
  const rates: FxRates = { ...DEFAULT_FX_RATES };
  for (const q of quotes) {
    const u = q.symbol.toUpperCase();
    if (!q.price || q.price <= 0) continue;
    if (u === "EURUSD=X") rates.USD = q.price;
    else if (u === "EURGBP=X") rates.GBP = q.price;
    else if (u === "EURCHF=X") rates.CHF = q.price;
    else if (u === "EURDKK=X") rates.DKK = q.price;
    else if (u === "EURSEK=X") rates.SEK = q.price;
  }
  return rates;
}

export function inferAssetCurrency(
  symbol: string,
  explicitCurrency?: string
): string {
  if (explicitCurrency && explicitCurrency.trim()) {
    return explicitCurrency.trim();
  }
  const u = symbol.trim().toUpperCase();
  if (
    u.endsWith(".BR") ||
    u.endsWith(".AS") ||
    u.endsWith(".PA") ||
    u.endsWith(".DE") ||
    u.endsWith(".MI") ||
    u.endsWith(".MC") ||
    u.endsWith(".VI") ||
    u.endsWith(".LS") ||
    u.endsWith(".HE") ||
    u.endsWith(".IR")
  ) {
    return "EUR";
  }
  if (u.endsWith(".L")) return "GBp";
  if (u.endsWith(".SW")) return "CHF";
  if (u.endsWith(".CO")) return "DKK";
  if (u.endsWith(".ST")) return "SEK";
  return "USD";
}

export function convertToEur(
  amount: number,
  currency: string,
  rates: FxRates
): number {
  if (currency === "GBp" || currency === "GBX") {
    return rates.GBP > 0 ? amount / 100 / rates.GBP : amount / 100;
  }
  const c = currency.toUpperCase();
  if (c === "EUR") return amount;
  if (c === "USD" || c === "USDT" || c === "USDC" || c === "BUSD") {
    return rates.USD > 0 ? amount / rates.USD : amount;
  }
  if (c === "GBP") return rates.GBP > 0 ? amount / rates.GBP : amount;
  if (c === "CHF") return rates.CHF > 0 ? amount / rates.CHF : amount;
  if (c === "DKK") return rates.DKK > 0 ? amount / rates.DKK : amount;
  if (c === "SEK") return rates.SEK > 0 ? amount / rates.SEK : amount;
  return rates.USD > 0 ? amount / rates.USD : amount;
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: "EUR" | "USD",
  rates: FxRates
): number {
  const eurVal = convertToEur(amount, fromCurrency, rates);
  if (toCurrency === "EUR") return eurVal;
  return eurVal * rates.USD;
}

export function appendEquitySnapshot(
  storageKey: string,
  totalEur: number,
  earliestTradeMs?: number
): void {
  try {
    const raw = localStorage.getItem(storageKey);
    const list: Array<{ time: number; value: number }> = raw
      ? JSON.parse(raw)
      : [];
    const nowSec = Math.floor(Date.now() / 1000);
    const val = Number(totalEur.toFixed(2));
    if (list.length === 0) {
      const startSec = earliestTradeMs
        ? Math.floor(earliestTradeMs / 1000) - 60
        : nowSec - 60;
      list.push(
        { time: startSec, value: 10000 },
        { time: Math.max(startSec + 10, nowSec), value: val }
      );
    } else {
      const last = list[list.length - 1];
      if (nowSec - last.time >= 20 || Math.abs(val - last.value) >= 0.2) {
        if (nowSec > last.time) {
          list.push({ time: nowSec, value: val });
        } else {
          list[list.length - 1] = { time: last.time, value: val };
        }
      } else {
        return;
      }
    }
    localStorage.setItem(storageKey, JSON.stringify(list.slice(-500)));
  } catch {
    // ignore storage errors
  }
}
