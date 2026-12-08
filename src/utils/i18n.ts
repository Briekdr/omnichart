export type Language = "nl" | "en" | "de" | "fr";

export interface Translations {
  // Common
  back: string;
  saved: string;
  open: string;
  all: string;
  cancel: string;
  reset: string;
  skip: string;

  // HomeScreen
  live: string;
  settings: string;
  terminal: string;
  heroTitle: string;
  searchPlaceholder: string;
  searching: string;
  aiAnalyst: string;
  alerts: string;
  sentiment: string;
  markets: string;
  catAll: string;
  catCrypto: string;
  catStocks: string;
  catForex: string;
  catCommodities: string;
  news: string;
  calendar: string;
  loadingNews: string;
  openMore: string;

  // SettingsPage
  settingsTitle: string;
  secGeneral: string;
  secGeneralDesc: string;
  secThemes: string;
  secThemesDesc: string;
  secAI: string;
  secAIDesc: string;
  secCharts: string;
  secChartsDesc: string;
  secData: string;
  secDataDesc: string;

  fullscreenTitle: string;
  fullscreenDesc: string;
  toggleF11: string;
  languageTitle: string;
  languageDesc: string;

  themesDesc: string;
  aiSubtitle: string;
  aiLocalTitle: string;
  aiLocalDesc: string;
  aiExternalTitle: string;
  aiExternalDesc: string;
  modelName: string;
  apiKeyLabel: string;

  chartsSubtitle: string;
  activeLayout: string;
  layout1: string;
  layout2h: string;
  layout2v: string;
  layout4: string;

  dataSubtitle: string;
  watchlistItems: string;
  configuredAlerts: string;
  resetTitle: string;
  resetDesc: string;

  // TopBar
  indicators: string;
  unlimitedIndicators: string;
  period: string;
  aiAnalysisBtn: string;
  quickMarketsHint: string;
  searchResults: string;

  // DrawingToolbar
  toolCursor: string;
  toolTrendline: string;
  toolHline: string;
  toolFib: string;
  toolMeasure: string;
  toolClear: string;
  toolShortCursor: string;
  toolShortTrend: string;
  toolShortHline: string;
  toolShortFib: string;
  toolShortMeasure: string;
  toolShortClear: string;

  // RightSidebar
  tabMarkets: string;
  tabNews: string;
  tabAlerts: string;
  tabAI: string;
  addTickerPlaceholder: string;
  fearGreedTitle: string;
  sentimentLabel: string;
  loading: string;
  macroCalendar: string;
  liveMarketNews: string;
  newPriceAlert: string;
  above: string;
  below: string;
  targetPrice: string;
  addAlertUnlimited: string;
  noAlertsYet: string;
  triggered: string;
  activeLiveCheck: string;
  analyzeBtn: string;
  patterns: string;
  drawSRLines: string;
  askAIPlaceholder: string;
  aiModeLabel: string;

  // Portfolio
  portfolio: string;
  portfolioSubtitle: string;
  totalValue: string;
  totalInvested: string;
  totalPnL: string;
  allocation: string;
  allocationSectors: string;
  viewBar: string;
  viewPie: string;
  addPosition: string;
  tickerPlaceholder: string;
  quantity: string;
  avgBuyPrice: string;
  avgBuyPriceOptional: string;
  currentPrice: string;
  positionValue: string;
  noPositions: string;

  // WorldMap
  worldMap: string;
  worldMapSubtitle: string;
  indexPositive: string;
  indexNegative: string;
  noMarketData: string;
  clickCountryHint: string;
  map2d: string;
  map3d: string;

  // Updates
  updateChannelTitle: string;
  updateChannelDesc: string;
  updateAvailable: string;
  updateNow: string;
  updating: string;
  later: string;
  checkUpdates: string;
  upToDate: string;

  // Watchlist Page
  watchlistTitle: string;
  watchlistSubtitle: string;
  filterInList: string;
  sortBy: string;
  sortName: string;
  sortPrice: string;
  sortChange: string;
  openChart: string;
  setAlert: string;
  emptyWatchlist: string;
  newFolderPlaceholder: string;
  createFolder: string;
  addedPrice: string;
  sinceStart: string;
  change24h: string;
  noFoldersYet: string;
  emptyFolderHint: string;

  // Company Dashboard
  openProChart: string;
  addToWatchlist: string;
  dayRange: string;
  week52Range: string;
  prevClose: string;
  volumeLabel: string;
  technicalSnapshot: string;
  companyNews: string;
}

const NL: Translations = {
  back: "Terug",
  saved: "Opgeslagen",
  open: "Openen",
  all: "Alles",
  cancel: "Annuleren",
  reset: "Reset",
  skip: "Overslaan",

  live: "Live",
  settings: "Instellingen",
  terminal: "Terminal",
  heroTitle: "Waar wil je naar kijken?",
  searchPlaceholder: "Zoek bedrijf of ticker...",
  searching: "Zoeken...",
  aiAnalyst: "AI Analist",
  alerts: "Alerts",
  sentiment: "Sentiment",
  markets: "Markten",
  catAll: "Alles",
  catCrypto: "Crypto",
  catStocks: "Aandelen",
  catForex: "Forex",
  catCommodities: "Grondstoffen",
  news: "Nieuws",
  calendar: "Agenda",
  loadingNews: "Nieuws laden...",
  openMore: "Openen →",

  settingsTitle: "Instellingen",
  secGeneral: "Algemeen & Venster",
  secGeneralDesc: "Taal, fullscreen & weergave",
  secThemes: "Themes",
  secThemesDesc: "Kleuren & uitstraling",
  secAI: "AI Engine",
  secAIDesc: "Lokaal of externe LLM",
  secCharts: "Grafieken & Layout",
  secChartsDesc: "Standaard layout & stijl",
  secData: "Data & Alerts",
  secDataDesc: "Watchlist & opslag",

  fullscreenTitle: "Fullscreen Modus",
  fullscreenDesc: "Schakel tussen volledig scherm en venster (sneltoets: F11).",
  toggleF11: "Toggle F11",
  languageTitle: "Taal",
  languageDesc: "Kies de taal van de volledige OmniChart interface.",

  themesDesc: "Kies een kleurenthema voor de volledige app en alle grafieken.",
  aiSubtitle: "Kies tussen de gratis ingebouwde patroon-engine of een eigen LLM-endpoint.",
  aiLocalTitle: "Lokale Engine (Gratis)",
  aiLocalDesc: "Instant candlestick-patronen, RSI/EMA/MACD scoring en Support/Resistance zonder API key.",
  aiExternalTitle: "Externe LLM / Ollama",
  aiExternalDesc: "Koppel OpenAI, Groq, OpenRouter of lokaal draaiende Ollama voor vrije markt-chat.",
  modelName: "Model naam",
  apiKeyLabel: "API Key (optioneel voor lokaal Ollama)",

  chartsSubtitle: "Stel je standaard multi-chart grid in.",
  activeLayout: "Actieve Terminal Layout",
  layout1: "1 Grafiek",
  layout2h: "2 Naast elkaar",
  layout2v: "2 Onder elkaar",
  layout4: "4 Grid (2x2)",

  dataSubtitle: "Overzicht van lokaal opgeslagen watchlist en alerts.",
  watchlistItems: "Watchlist items",
  configuredAlerts: "Ingestelde Alerts",
  resetTitle: "Lokale instellingen resetten",
  resetDesc: "Herstelt standaard watchlist, layouts, thema en alerts.",

  indicators: "Indicatoren",
  unlimitedIndicators: "Onbeperkte Indicatoren",
  period: "Periode",
  aiAnalysisBtn: "AI Analyse",
  quickMarketsHint: "Snelle markten (of typ naam/ticker + Enter)",
  searchResults: "Zoekresultaten",

  toolCursor: "Crosshair / Navigeren",
  toolTrendline: "Trendlijn (2 klikken)",
  toolHline: "Horizontale Lijn (1 klik)",
  toolFib: "Fibonacci Retracement (2 klikken)",
  toolMeasure: "Prijs / % Meten (2 klikken)",
  toolClear: "Alle tekeningen wissen op actieve grafiek",
  toolShortCursor: "Crosshair",
  toolShortTrend: "Trendlijn",
  toolShortHline: "Horizontaal",
  toolShortFib: "Fibonacci",
  toolShortMeasure: "Meten",
  toolShortClear: "Wissen",

  tabMarkets: "Markten",
  tabNews: "Nieuws",
  tabAlerts: "Alerts",
  tabAI: "AI",
  addTickerPlaceholder: "Ticker toevoegen (bijv. MSFT)",
  fearGreedTitle: "Crypto Fear & Greed Index",
  sentimentLabel: "Sentiment",
  loading: "Laden...",
  macroCalendar: "Macro Economische Kalender",
  liveMarketNews: "Live Markt Nieuws",
  newPriceAlert: "Nieuwe Prijs Alert",
  above: "Boven (≥)",
  below: "Onder (≤)",
  targetPrice: "Doelprijs",
  addAlertUnlimited: "Alert Toevoegen (Onbeperkt)",
  noAlertsYet: "Nog geen prijs-alerts ingesteld.",
  triggered: "Afgegaan!",
  activeLiveCheck: "Actief (live check)",
  analyzeBtn: "Analyseer",
  patterns: "Patronen",
  drawSRLines: "Teken S/R Lijnen op Grafiek",
  askAIPlaceholder: "Bijv. Wat zijn de kansen voor een breakout?",
  aiModeLabel: "Vraag de AI Analist",

  portfolio: "Portfolio",
  portfolioSubtitle: "Live waarde, winst/verlies en verdeling van al je posities.",
  totalValue: "Totale Waarde",
  totalInvested: "Ingelegd",
  totalPnL: "Winst / Verlies",
  allocation: "Verdeling",
  allocationSectors: "Verdeling per Sector",
  viewBar: "Lijn",
  viewPie: "Taartdiagram",
  addPosition: "Positie toevoegen",
  tickerPlaceholder: "Ticker of naam (bijv. BTCUSDT, NVDA, SYENS.BR)",
  quantity: "Aantal",
  avgBuyPrice: "Gem. aankoopprijs",
  avgBuyPriceOptional: "Gem. aankoopprijs (optioneel)",
  currentPrice: "Huidige koers",
  positionValue: "Waarde",
  noPositions: "Nog geen posities in je portfolio. Voeg hierboven je eerste positie toe.",

  worldMap: "Wereldkaart",
  worldMapSubtitle: "Live dagprestaties van nationale beursindices wereldwijd.",
  indexPositive: "Positief (+)",
  indexNegative: "Negatief (-)",
  noMarketData: "Geen index gekoppeld",
  clickCountryHint: "Klik op een groen of rood land om de grafiek te openen",
  map2d: "2D Kaart",
  map3d: "3D Globe",

  updateChannelTitle: "Beta Versies",
  updateChannelDesc: "Aan: altijd de nieuwste (mogelijk experimentele) versie downloaden. Uit: alleen updaten bij nieuwe stabiele Main releases.",
  updateAvailable: "Nieuwe OmniChart update beschikbaar",
  updateNow: "Updaten & Herstarten",
  updating: "Downloaden...",
  later: "Later",
  checkUpdates: "Controleer op updates",
  upToDate: "Je gebruikt de nieuwste versie",

  watchlistTitle: "Watchlist",
  watchlistSubtitle: "Volg al je favoriete aandelen, crypto, forex en grondstoffen live.",
  filterInList: "Filter in lijst...",
  sortBy: "Sorteer",
  sortName: "Naam",
  sortPrice: "Prijs",
  sortChange: "24u %",
  openChart: "Grafiek",
  setAlert: "Alert",
  emptyWatchlist: "Geen items gevonden in deze folder.",
  newFolderPlaceholder: "Nieuwe folder naam...",
  createFolder: "Folder maken",
  addedPrice: "Startkoers",
  sinceStart: "Sinds start",
  change24h: "24u %",
  noFoldersYet: "Nog geen watchlist folders. Maak hierboven je eerste folder aan (bijv. Tech, België of Crypto).",
  emptyFolderHint: "Deze folder is leeg. Voeg hierboven een bedrijf of crypto toe om hem vanaf nu te volgen.",

  openProChart: "Open Pro Grafiek",
  addToWatchlist: "+ Watchlist",
  dayRange: "Dagbereik",
  week52Range: "52-Week Bereik",
  prevClose: "Vorige sluiting",
  volumeLabel: "Volume",
  technicalSnapshot: "AI Technische Analyse",
  companyNews: "Bedrijfsnieuws",
};

const EN: Translations = {
  back: "Back",
  saved: "Saved",
  open: "Open",
  all: "All",
  cancel: "Cancel",
  reset: "Reset",
  skip: "Skip",

  live: "Live",
  settings: "Settings",
  terminal: "Terminal",
  heroTitle: "What would you like to view?",
  searchPlaceholder: "Search company or ticker...",
  searching: "Searching...",
  aiAnalyst: "AI Analyst",
  alerts: "Alerts",
  sentiment: "Sentiment",
  markets: "Markets",
  catAll: "All",
  catCrypto: "Crypto",
  catStocks: "Stocks",
  catForex: "Forex",
  catCommodities: "Commodities",
  news: "News",
  calendar: "Calendar",
  loadingNews: "Loading news...",
  openMore: "Open →",

  settingsTitle: "Settings",
  secGeneral: "General & Window",
  secGeneralDesc: "Language, fullscreen & display",
  secThemes: "Themes",
  secThemesDesc: "Colors & appearance",
  secAI: "AI Engine",
  secAIDesc: "Local or external LLM",
  secCharts: "Charts & Layout",
  secChartsDesc: "Default layout & style",
  secData: "Data & Alerts",
  secDataDesc: "Watchlist & storage",

  fullscreenTitle: "Fullscreen Mode",
  fullscreenDesc: "Toggle between fullscreen and windowed mode (shortcut: F11).",
  toggleF11: "Toggle F11",
  languageTitle: "Language",
  languageDesc: "Choose the language for the entire OmniChart interface.",

  themesDesc: "Choose a color theme for the entire app and all charts.",
  aiSubtitle: "Choose between the free built-in pattern engine or your own LLM endpoint.",
  aiLocalTitle: "Local Engine (Free)",
  aiLocalDesc: "Instant candlestick patterns, RSI/EMA/MACD scoring and Support/Resistance with no API key.",
  aiExternalTitle: "External LLM / Ollama",
  aiExternalDesc: "Connect OpenAI, Groq, OpenRouter or local Ollama for free-form market chat.",
  modelName: "Model name",
  apiKeyLabel: "API Key (optional for local Ollama)",

  chartsSubtitle: "Configure your default multi-chart grid.",
  activeLayout: "Active Terminal Layout",
  layout1: "1 Chart",
  layout2h: "2 Side by Side",
  layout2v: "2 Stacked",
  layout4: "4 Grid (2x2)",

  dataSubtitle: "Overview of locally stored watchlist and alerts.",
  watchlistItems: "Watchlist items",
  configuredAlerts: "Configured Alerts",
  resetTitle: "Reset local settings",
  resetDesc: "Restores default watchlist, layouts, theme and alerts.",

  indicators: "Indicators",
  unlimitedIndicators: "Unlimited Indicators",
  period: "Period",
  aiAnalysisBtn: "AI Analysis",
  quickMarketsHint: "Quick markets (or type name/ticker + Enter)",
  searchResults: "Search results",

  toolCursor: "Crosshair / Navigate",
  toolTrendline: "Trendline (2 clicks)",
  toolHline: "Horizontal Line (1 click)",
  toolFib: "Fibonacci Retracement (2 clicks)",
  toolMeasure: "Price / % Measure (2 clicks)",
  toolClear: "Clear all drawings on active chart",
  toolShortCursor: "Crosshair",
  toolShortTrend: "Trendline",
  toolShortHline: "Horizontal",
  toolShortFib: "Fibonacci",
  toolShortMeasure: "Measure",
  toolShortClear: "Clear",

  tabMarkets: "Markets",
  tabNews: "News",
  tabAlerts: "Alerts",
  tabAI: "AI",
  addTickerPlaceholder: "Add ticker (e.g. MSFT)",
  fearGreedTitle: "Crypto Fear & Greed Index",
  sentimentLabel: "Sentiment",
  loading: "Loading...",
  macroCalendar: "Macro Economic Calendar",
  liveMarketNews: "Live Market News",
  newPriceAlert: "New Price Alert",
  above: "Above (≥)",
  below: "Below (≤)",
  targetPrice: "Target price",
  addAlertUnlimited: "Add Alert (Unlimited)",
  noAlertsYet: "No price alerts set yet.",
  triggered: "Triggered!",
  activeLiveCheck: "Active (live check)",
  analyzeBtn: "Analyze",
  patterns: "Patterns",
  drawSRLines: "Plot S/R Lines on Chart",
  askAIPlaceholder: "E.g. What are the odds of a breakout?",
  aiModeLabel: "Ask AI Analyst",

  portfolio: "Portfolio",
  portfolioSubtitle: "Live value, profit/loss and allocation of all your holdings.",
  totalValue: "Total Value",
  totalInvested: "Invested",
  totalPnL: "Profit / Loss",
  allocation: "Allocation",
  allocationSectors: "Sector Allocation",
  viewBar: "Bar",
  viewPie: "Pie Chart",
  addPosition: "Add position",
  tickerPlaceholder: "Ticker or name (e.g. BTCUSDT, NVDA, SYENS.BR)",
  quantity: "Quantity",
  avgBuyPrice: "Avg. buy price",
  avgBuyPriceOptional: "Avg. buy price (optional)",
  currentPrice: "Live price",
  positionValue: "Value",
  noPositions: "No positions in your portfolio yet. Add your first position above.",

  worldMap: "World Map",
  worldMapSubtitle: "Live daily performance of national stock indices worldwide.",
  indexPositive: "Positive (+)",
  indexNegative: "Negative (-)",
  noMarketData: "No index linked",
  clickCountryHint: "Click any green or red country to open its chart",
  map2d: "2D Map",
  map3d: "3D Globe",

  updateChannelTitle: "Beta Versions",
  updateChannelDesc: "On: always download the newest (possibly experimental) version. Off: only auto-update on new stable Main releases.",
  updateAvailable: "New OmniChart update available",
  updateNow: "Update & Restart",
  updating: "Downloading...",
  later: "Later",
  checkUpdates: "Check for updates",
  upToDate: "You are on the latest version",

  watchlistTitle: "Watchlist",
  watchlistSubtitle: "Track all your favorite stocks, crypto, forex and commodities live.",
  filterInList: "Filter list...",
  sortBy: "Sort",
  sortName: "Name",
  sortPrice: "Price",
  sortChange: "24h %",
  openChart: "Chart",
  setAlert: "Alert",
  emptyWatchlist: "No items found in this folder.",
  newFolderPlaceholder: "New folder name...",
  createFolder: "Create folder",
  addedPrice: "Start price",
  sinceStart: "Since start",
  change24h: "24h %",
  noFoldersYet: "No watchlist folders yet. Create your first folder above (e.g. Tech, Europe or Crypto).",
  emptyFolderHint: "This folder is empty. Add a stock or crypto above to track it from right now.",

  openProChart: "Open Pro Chart",
  addToWatchlist: "+ Watchlist",
  dayRange: "Day Range",
  week52Range: "52-Week Range",
  prevClose: "Previous Close",
  volumeLabel: "Volume",
  technicalSnapshot: "AI Technical Snapshot",
  companyNews: "Company News",
};

const DE: Translations = {
  back: "Zurück",
  saved: "Gespeichert",
  open: "Öffnen",
  all: "Alle",
  cancel: "Abbrechen",
  reset: "Zurücksetzen",
  skip: "Überspringen",

  live: "Live",
  settings: "Einstellungen",
  terminal: "Terminal",
  heroTitle: "Was möchtest du ansehen?",
  searchPlaceholder: "Firma oder Ticker suchen...",
  searching: "Suche...",
  aiAnalyst: "KI-Analyst",
  alerts: "Alarme",
  sentiment: "Stimmung",
  markets: "Märkte",
  catAll: "Alle",
  catCrypto: "Krypto",
  catStocks: "Aktien",
  catForex: "Forex",
  catCommodities: "Rohstoffe",
  news: "Nachrichten",
  calendar: "Kalender",
  loadingNews: "Nachrichten laden...",
  openMore: "Öffnen →",

  settingsTitle: "Einstellungen",
  secGeneral: "Allgemein & Fenster",
  secGeneralDesc: "Sprache, Vollbild & Anzeige",
  secThemes: "Themes",
  secThemesDesc: "Farben & Design",
  secAI: "KI-Engine",
  secAIDesc: "Lokal oder externes LLM",
  secCharts: "Charts & Layout",
  secChartsDesc: "Standard-Layout & Stil",
  secData: "Daten & Alarme",
  secDataDesc: "Watchlist & Speicher",

  fullscreenTitle: "Vollbildmodus",
  fullscreenDesc: "Zwischen Vollbild und Fenster wechseln (Tastenkürzel: F11).",
  toggleF11: "F11 umschalten",
  languageTitle: "Sprache",
  languageDesc: "Wähle die Sprache für die gesamte OmniChart-Oberfläche.",

  themesDesc: "Wähle ein Farbthema für die gesamte App und alle Charts.",
  aiSubtitle: "Wähle zwischen der kostenlosen lokalen Muster-Engine oder einem eigenen LLM-Endpunkt.",
  aiLocalTitle: "Lokale Engine (Kostenlos)",
  aiLocalDesc: "Sofortige Candlestick-Muster, RSI/EMA/MACD-Bewertung und Support/Resistance ohne API-Key.",
  aiExternalTitle: "Externes LLM / Ollama",
  aiExternalDesc: "Verbinde OpenAI, Groq, OpenRouter oder lokales Ollama für freien Markt-Chat.",
  modelName: "Modellname",
  apiKeyLabel: "API-Schlüssel (optional für lokales Ollama)",

  chartsSubtitle: "Konfiguriere dein Standard-Multi-Chart-Grid.",
  activeLayout: "Aktives Terminal-Layout",
  layout1: "1 Chart",
  layout2h: "2 Nebeneinander",
  layout2v: "2 Übereinander",
  layout4: "4 Grid (2x2)",

  dataSubtitle: "Übersicht über lokal gespeicherte Watchlist und Alarme.",
  watchlistItems: "Watchlist-Einträge",
  configuredAlerts: "Eingestellte Alarme",
  resetTitle: "Lokale Einstellungen zurücksetzen",
  resetDesc: "Stellt Standard-Watchlist, Layouts, Theme und Alarme wieder her.",

  indicators: "Indikatoren",
  unlimitedIndicators: "Unbegrenzte Indikatoren",
  period: "Periode",
  aiAnalysisBtn: "KI-Analyse",
  quickMarketsHint: "Schnellmärkte (oder Name/Ticker + Enter)",
  searchResults: "Suchergebnisse",

  toolCursor: "Fadenkreuz / Navigieren",
  toolTrendline: "Trendlinie (2 Klicks)",
  toolHline: "Horizontale Linie (1 Klick)",
  toolFib: "Fibonacci Retracement (2 Klicks)",
  toolMeasure: "Preis / % Messen (2 Klicks)",
  toolClear: "Alle Zeichnungen im aktiven Chart löschen",
  toolShortCursor: "Fadenkreuz",
  toolShortTrend: "Trendlinie",
  toolShortHline: "Horizontal",
  toolShortFib: "Fibonacci",
  toolShortMeasure: "Messen",
  toolShortClear: "Löschen",

  tabMarkets: "Märkte",
  tabNews: "News",
  tabAlerts: "Alarme",
  tabAI: "KI",
  addTickerPlaceholder: "Ticker hinzufügen (z.B. MSFT)",
  fearGreedTitle: "Crypto Fear & Greed Index",
  sentimentLabel: "Stimmung",
  loading: "Laden...",
  macroCalendar: "Makro-Wirtschaftskalender",
  liveMarketNews: "Live-Marktnachrichten",
  newPriceAlert: "Neuer Preisalarm",
  above: "Über (≥)",
  below: "Unter (≤)",
  targetPrice: "Zielpreis",
  addAlertUnlimited: "Alarm hinzufügen (Unbegrenzt)",
  noAlertsYet: "Noch keine Preisalarme eingerichtet.",
  triggered: "Ausgelöst!",
  activeLiveCheck: "Aktiv (Live-Prüfung)",
  analyzeBtn: "Analysieren",
  patterns: "Muster",
  drawSRLines: "S/R-Linien im Chart zeichnen",
  askAIPlaceholder: "Z.B. Wie stehen die Chancen für einen Ausbruch?",
  aiModeLabel: "KI-Analyst fragen",

  portfolio: "Portfolio",
  portfolioSubtitle: "Live-Wert, Gewinn/Verlust und Aufteilung all deiner Positionen.",
  totalValue: "Gesamtwert",
  totalInvested: "Investiert",
  totalPnL: "Gewinn / Verlust",
  allocation: "Aufteilung",
  allocationSectors: "Aufteilung nach Sektor",
  viewBar: "Balken",
  viewPie: "Kreisdiagramm",
  addPosition: "Position hinzufügen",
  tickerPlaceholder: "Ticker oder Name (z.B. BTCUSDT, NVDA, SYENS.BR)",
  quantity: "Menge",
  avgBuyPrice: "Ø Kaufpreis",
  avgBuyPriceOptional: "Ø Kaufpreis (optional)",
  currentPrice: "Aktueller Kurs",
  positionValue: "Wert",
  noPositions: "Noch keine Positionen im Portfolio. Füge oben deine erste Position hinzu.",

  worldMap: "Weltkarte",
  worldMapSubtitle: "Live-Tagesperformance nationaler Aktienindizes weltweit.",
  indexPositive: "Positiv (+)",
  indexNegative: "Negativ (-)",
  noMarketData: "Kein Index verknüpft",
  clickCountryHint: "Klicke auf ein grünes oder rotes Land, um den Chart zu öffnen",
  map2d: "2D Karte",
  map3d: "3D Globus",

  updateChannelTitle: "Beta-Versionen",
  updateChannelDesc: "Ein: immer die neueste (evtl. experimentelle) Version laden. Aus: nur bei neuen stabilen Main-Releases updaten.",
  updateAvailable: "Neues OmniChart-Update verfügbar",
  updateNow: "Updaten & Neustarten",
  updating: "Wird geladen...",
  later: "Später",
  checkUpdates: "Nach Updates suchen",
  upToDate: "Du nutzt die neueste Version",

  watchlistTitle: "Watchlist",
  watchlistSubtitle: "Verfolge alle deine Lieblingsaktien, Krypto, Forex und Rohstoffe live.",
  filterInList: "In Liste filtern...",
  sortBy: "Sortieren",
  sortName: "Name",
  sortPrice: "Preis",
  sortChange: "24h %",
  openChart: "Chart",
  setAlert: "Alarm",
  emptyWatchlist: "Keine Einträge in diesem Ordner.",
  newFolderPlaceholder: "Neuer Ordnername...",
  createFolder: "Ordner erstellen",
  addedPrice: "Startkurs",
  sinceStart: "Seit Start",
  change24h: "24h %",
  noFoldersYet: "Noch keine Watchlist-Ordner. Erstelle oben deinen ersten Ordner.",
  emptyFolderHint: "Dieser Ordner ist leer. Füge oben eine Aktie oder Krypto hinzu.",

  openProChart: "Pro-Chart öffnen",
  addToWatchlist: "+ Watchlist",
  dayRange: "Tagesspanne",
  week52Range: "52-Wochen-Spanne",
  prevClose: "Vortagesschluss",
  volumeLabel: "Volumen",
  technicalSnapshot: "KI-Technik-Überblick",
  companyNews: "Unternehmensnews",
};

const FR: Translations = {
  back: "Retour",
  saved: "Enregistré",
  open: "Ouvrir",
  all: "Tout",
  cancel: "Annuler",
  reset: "Réinitialiser",
  skip: "Passer",

  live: "En direct",
  settings: "Paramètres",
  terminal: "Terminal",
  heroTitle: "Que souhaitez-vous consulter ?",
  searchPlaceholder: "Rechercher société ou ticker...",
  searching: "Recherche...",
  aiAnalyst: "Analyste IA",
  alerts: "Alertes",
  sentiment: "Sentiment",
  markets: "Marchés",
  catAll: "Tout",
  catCrypto: "Crypto",
  catStocks: "Actions",
  catForex: "Forex",
  catCommodities: "Matières 1ères",
  news: "Actualités",
  calendar: "Calendrier",
  loadingNews: "Chargement des actualités...",
  openMore: "Ouvrir →",

  settingsTitle: "Paramètres",
  secGeneral: "Général & Fenêtre",
  secGeneralDesc: "Langue, plein écran & affichage",
  secThemes: "Thèmes",
  secThemesDesc: "Couleurs & apparence",
  secAI: "Moteur IA",
  secAIDesc: "Local ou LLM externe",
  secCharts: "Graphiques & Grille",
  secChartsDesc: "Disposition & style par défaut",
  secData: "Données & Alertes",
  secDataDesc: "Watchlist & stockage",

  fullscreenTitle: "Mode Plein Écran",
  fullscreenDesc: "Basculer entre plein écran et fenêtre (raccourci : F11).",
  toggleF11: "Basculer F11",
  languageTitle: "Langue",
  languageDesc: "Choisissez la langue de toute l'interface OmniChart.",

  themesDesc: "Choisissez un thème de couleurs pour toute l'application et les graphiques.",
  aiSubtitle: "Choisissez entre le moteur de détection local gratuit ou votre propre LLM.",
  aiLocalTitle: "Moteur Local (Gratuit)",
  aiLocalDesc: "Détection instantanée des chandeliers, scores RSI/EMA/MACD et Support/Résistance sans clé API.",
  aiExternalTitle: "LLM Externe / Ollama",
  aiExternalDesc: "Connectez OpenAI, Groq, OpenRouter ou Ollama local pour discuter avec l'IA.",
  modelName: "Nom du modèle",
  apiKeyLabel: "Clé API (optionnelle pour Ollama local)",

  chartsSubtitle: "Configurez votre grille multi-graphiques par défaut.",
  activeLayout: "Disposition Active du Terminal",
  layout1: "1 Graphique",
  layout2h: "2 Côte à côte",
  layout2v: "2 Empilés",
  layout4: "Grille 4 (2x2)",

  dataSubtitle: "Aperçu de la watchlist et des alertes enregistrées localement.",
  watchlistItems: "Éléments Watchlist",
  configuredAlerts: "Alertes Configurées",
  resetTitle: "Réinitialiser les paramètres locaux",
  resetDesc: "Restaure la watchlist, les dispositions, le thème et les alertes par défaut.",

  indicators: "Indicateurs",
  unlimitedIndicators: "Indicateurs Illimités",
  period: "Période",
  aiAnalysisBtn: "Analyse IA",
  quickMarketsHint: "Marchés rapides (ou tapez nom/ticker + Entrée)",
  searchResults: "Résultats de recherche",

  toolCursor: "Réticule / Naviguer",
  toolTrendline: "Ligne de tendance (2 clics)",
  toolHline: "Ligne horizontale (1 clic)",
  toolFib: "Retracement Fibonacci (2 clics)",
  toolMeasure: "Mesurer Prix / % (2 clics)",
  toolClear: "Effacer tous les dessins du graphique actif",
  toolShortCursor: "Réticule",
  toolShortTrend: "Tendance",
  toolShortHline: "Horizontale",
  toolShortFib: "Fibonacci",
  toolShortMeasure: "Mesurer",
  toolShortClear: "Effacer",

  tabMarkets: "Marchés",
  tabNews: "Actus",
  tabAlerts: "Alertes",
  tabAI: "IA",
  addTickerPlaceholder: "Ajouter un ticker (ex. MSFT)",
  fearGreedTitle: "Indice Fear & Greed Crypto",
  sentimentLabel: "Sentiment",
  loading: "Chargement...",
  macroCalendar: "Calendrier Macro-Économique",
  liveMarketNews: "Actualités du Marché",
  newPriceAlert: "Nouvelle Alerte de Prix",
  above: "Au-dessus (≥)",
  below: "En-dessous (≤)",
  targetPrice: "Prix cible",
  addAlertUnlimited: "Ajouter Alerte (Illimité)",
  noAlertsYet: "Aucune alerte de prix définie.",
  triggered: "Déclenchée !",
  activeLiveCheck: "Active (suivi en direct)",
  analyzeBtn: "Analyser",
  patterns: "Figures",
  drawSRLines: "Tracer S/R sur le Graphique",
  askAIPlaceholder: "Ex. Quelles sont les chances d'un breakout ?",
  aiModeLabel: "Demander à l'Analyste IA",

  portfolio: "Portefeuille",
  portfolioSubtitle: "Valeur en direct, gains/pertes et répartition de vos positions.",
  totalValue: "Valeur Totale",
  totalInvested: "Investi",
  totalPnL: "Gain / Perte",
  allocation: "Répartition",
  allocationSectors: "Répartition par Secteur",
  viewBar: "Barre",
  viewPie: "Camembert",
  addPosition: "Ajouter une position",
  tickerPlaceholder: "Ticker ou nom (ex. BTCUSDT, NVDA, SYENS.BR)",
  quantity: "Quantité",
  avgBuyPrice: "Prix d'achat moy.",
  avgBuyPriceOptional: "Prix d'achat (optionnel)",
  currentPrice: "Cours actuel",
  positionValue: "Valeur",
  noPositions: "Aucune position dans votre portefeuille. Ajoutez votre première position ci-dessus.",

  worldMap: "Carte Mondiale",
  worldMapSubtitle: "Performance journalière en direct des indices boursiers nationaux.",
  indexPositive: "Positif (+)",
  indexNegative: "Négatif (-)",
  noMarketData: "Aucun indice lié",
  clickCountryHint: "Cliquez sur un pays vert ou rouge pour ouvrir son graphique",
  map2d: "Carte 2D",
  map3d: "Globe 3D",

  updateChannelTitle: "Versions Bêta",
  updateChannelDesc: "Activé : télécharger toujours la dernière version (expérimentale). Désactivé : mise à jour uniquement sur Main stable.",
  updateAvailable: "Nouvelle mise à jour OmniChart disponible",
  updateNow: "Mettre à jour & Redémarrer",
  updating: "Téléchargement...",
  later: "Plus tard",
  checkUpdates: "Vérifier les mises à jour",
  upToDate: "Vous utilisez la dernière version",

  watchlistTitle: "Watchlist",
  watchlistSubtitle: "Suivez en direct vos actions, cryptos, forex et matières premières.",
  filterInList: "Filtrer la liste...",
  sortBy: "Trier",
  sortName: "Nom",
  sortPrice: "Prix",
  sortChange: "24h %",
  openChart: "Graphique",
  setAlert: "Alerte",
  emptyWatchlist: "Aucun élément dans ce dossier.",
  newFolderPlaceholder: "Nom du nouveau dossier...",
  createFolder: "Créer un dossier",
  addedPrice: "Cours initial",
  sinceStart: "Depuis ajout",
  change24h: "24h %",
  noFoldersYet: "Aucun dossier de watchlist. Créez votre premier dossier ci-dessus.",
  emptyFolderHint: "Ce dossier est vide. Ajoutez une action ou crypto ci-dessus pour la suivre.",

  openProChart: "Ouvrir Graphique Pro",
  addToWatchlist: "+ Watchlist",
  dayRange: "Variation du jour",
  week52Range: "52 Semaines",
  prevClose: "Clôture préc.",
  volumeLabel: "Volume",
  technicalSnapshot: "Analyse Technique IA",
  companyNews: "Actualités",
};

export const TRANSLATIONS: Record<Language, Translations> = { nl: NL, en: EN, de: DE, fr: FR };

export const LANGUAGE_OPTIONS: Array<{ id: Language; label: string; native: string }> = [
  { id: "nl", label: "Nederlands", native: "NL" },
  { id: "en", label: "English", native: "EN" },
  { id: "de", label: "Deutsch", native: "DE" },
  { id: "fr", label: "Français", native: "FR" },
];

const SECTOR_MAP: Record<string, Record<Language, string>> = {
  "Financial Services": {
    nl: "Financiële diensten",
    en: "Financial Services",
    de: "Finanzdienstleistungen",
    fr: "Services financiers",
  },
  "Basic Materials": {
    nl: "Basismaterialen",
    en: "Basic Materials",
    de: "Grundstoffe",
    fr: "Matériaux de base",
  },
  Technology: {
    nl: "Technologie",
    en: "Technology",
    de: "Technologie",
    fr: "Technologie",
  },
  Healthcare: {
    nl: "Gezondheidszorg",
    en: "Healthcare",
    de: "Gesundheitswesen",
    fr: "Santé",
  },
  Industrials: {
    nl: "Industrie",
    en: "Industrials",
    de: "Industrie",
    fr: "Industrie",
  },
  "Consumer Cyclical": {
    nl: "Cyclische consumptie",
    en: "Consumer Cyclical",
    de: "Zyklische Konsumgüter",
    fr: "Consommation cyclique",
  },
  "Consumer Defensive": {
    nl: "Defensieve consumptie",
    en: "Consumer Defensive",
    de: "Basiskonsumgüter",
    fr: "Consommation de base",
  },
  Energy: {
    nl: "Energie",
    en: "Energy",
    de: "Energie",
    fr: "Énergie",
  },
  Utilities: {
    nl: "Nutsbedrijven",
    en: "Utilities",
    de: "Versorger",
    fr: "Services publics",
  },
  "Real Estate": {
    nl: "Vastgoed",
    en: "Real Estate",
    de: "Immobilien",
    fr: "Immobilier",
  },
  "Communication Services": {
    nl: "Communicatie",
    en: "Communication Services",
    de: "Kommunikation",
    fr: "Télécoms & Médias",
  },
  Commodities: {
    nl: "Grondstoffen",
    en: "Commodities",
    de: "Rohstoffe",
    fr: "Matières premières",
  },
  Crypto: {
    nl: "Crypto",
    en: "Crypto",
    de: "Krypto",
    fr: "Crypto",
  },
  Forex: {
    nl: "Forex",
    en: "Forex",
    de: "Forex",
    fr: "Forex",
  },
  "ETF & Index": {
    nl: "ETF & Index",
    en: "ETF & Index",
    de: "ETF & Index",
    fr: "ETF & Indice",
  },
  Overig: {
    nl: "Overig",
    en: "Other",
    de: "Sonstige",
    fr: "Autre",
  },
};

export function translateSector(sector: string, lang: Language): string {
  return SECTOR_MAP[sector]?.[lang] ?? sector;
}

export function formatNewsTime(pubDate: string, lang: Language): string {
  if (!pubDate) return "";
  const d = new Date(pubDate);
  if (isNaN(d.getTime())) return pubDate;

  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  let ago = "";
  if (diffSec < 60) {
    ago =
      lang === "nl"
        ? "zojuist"
        : lang === "de"
        ? "gerade eben"
        : lang === "fr"
        ? "à l'instant"
        : "just now";
  } else if (diffSec < 3600) {
    const m = Math.floor(diffSec / 60);
    ago =
      lang === "nl"
        ? `${m} min geleden`
        : lang === "de"
        ? `vor ${m} Min.`
        : lang === "fr"
        ? `il y a ${m} min`
        : `${m}m ago`;
  } else if (diffSec < 86400) {
    const h = Math.floor(diffSec / 3600);
    ago =
      lang === "nl"
        ? `${h} uur geleden`
        : lang === "de"
        ? `vor ${h} Std.`
        : lang === "fr"
        ? `il y a ${h}h`
        : `${h}h ago`;
  } else {
    const days = Math.floor(diffSec / 86400);
    ago =
      lang === "nl"
        ? `${days}d geleden`
        : lang === "de"
        ? `vor ${days}T`
        : lang === "fr"
        ? `il y a ${days}j`
        : `${days}d ago`;
  }

  const locale =
    lang === "nl" ? "nl-NL" : lang === "de" ? "de-DE" : lang === "fr" ? "fr-FR" : "en-US";
  const formatted = d.toLocaleString(locale, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  return `${ago} • ${formatted}`;
}
