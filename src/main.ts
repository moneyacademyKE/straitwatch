import { 
  MarketEvent, 
  MarketSignal, 
  GeminiAnalysis,
  Direction,
  Tone,
  Driver
} from "./domain/specs";
import { computeMarketSignal, incorporateMarketData, scoreArticle } from "./domain/transformers";
import { getInitialState, reduce, AppAction } from "./domain/store";

// --- Constants ---
const NEWS_REFRESH_MS = 5 * 60 * 1000;
const MARKET_REFRESH_MS = 60 * 1000;
const LIVE_CACHE_KEY = "straitwatch-live-cache-v1";
const BINANCE_CACHE_KEY = "straitwatch-binance-cache-v1";
const POLYMARKET_CACHE_KEY = "straitwatch-polymarket-cache-v1";
const MARITIME_CACHE_KEY = "straitwatch-maritime-cache-v1";
const TELEGRAM_CACHE_KEY = "straitwatch-telegram-cache-v1";
const GEMINI_MODEL_PATH = "v1beta/models/gemini-3.1-flash-lite-preview";

// --- State ---
let state = getInitialState();

function dispatch(action: AppAction) {
  state = reduce(state, action);
  renderApp();
}

// --- DOM Elements ---
const elements = {
  feed: document.querySelector("#feed")!,
  driverList: document.querySelector("#driverList")!,
  signalCard: document.querySelector("#signalCard")!,
  signalBadge: document.querySelector("#signalBadge")!,
  signalArrow: document.querySelector("#signalArrow")!,
  signalTitle: document.querySelector("#signalTitle")!,
  signalConfidence: document.querySelector("#signalConfidence")!,
  signalThesis: document.querySelector("#signalThesis")!,
  escalationScore: document.querySelector("#escalationScore")!,
  supplyScore: document.querySelector("#supplyScore")!,
  diplomacyScore: document.querySelector("#diplomacyScore")!,
  pressureScore: document.querySelector("#pressureScore")!,
  pressureMeter: document.querySelector("#pressureMeter") as HTMLElement,
  analysisStatus: document.querySelector("#analysisStatus")!,
  analysisModel: document.querySelector("#analysisModel")!,
  analysisVerdict: document.querySelector("#analysisVerdict")!,
  analysisText: document.querySelector("#analysisText")!,
  analysisPoints: document.querySelector("#analysisPoints")!,
  analysisCaveat: document.querySelector("#analysisCaveat")!,
  eventForm: document.querySelector("#eventForm") as HTMLFormElement,
  headlineInput: document.querySelector("#headlineInput") as HTMLInputElement,
  summaryInput: document.querySelector("#summaryInput") as HTMLTextAreaElement,
  severityInput: document.querySelector("#severityInput") as HTMLInputElement,
  supplyInput: document.querySelector("#supplyInput") as HTMLInputElement,
  diplomacyInput: document.querySelector("#diplomacyInput") as HTMLInputElement,
  promptInput: document.querySelector("#promptInput") as HTMLTextAreaElement,
  recalculateButton: document.querySelector("#recalculateButton")!,
  demoButton: document.querySelector("#demoButton")!,
  newsStatus: document.querySelector("#newsStatus")!,
  binanceStatus: document.querySelector("#binanceStatus")!,
  binanceList: document.querySelector("#binanceList")!,
  polymarketStatus: document.querySelector("#polymarketStatus")!,
  polymarketList: document.querySelector("#polymarketList")!,
  maritimeStatus: document.querySelector("#maritimeStatus")!,
  maritimeList: document.querySelector("#maritimeList")!,
  telegramStatus: document.querySelector("#telegramStatus")!,
  telegramList: document.querySelector("#telegramList")!,
  factsStatus: document.querySelector("#factsStatus")!,
  factsList: document.querySelector("#factsList")!
};

// --- Utilities ---
import {
  renderDrivers,
  renderFeed,
  renderBinanceMarkets,
  renderPolymarketMarkets,
  renderMaritimeIncidents,
  renderTelegramPosts,
  renderFactsSummary,
  formatRelativeTime,
  clamp,
  escapeHtml
} from "./view/templates";

function formatSigned(value: number): string {
  const rounded = Math.round(value);
  return `${rounded > 0 ? "+" : ""}${rounded}`;
}

// --- Data Fetching ---
async function fetchLiveNews(): Promise<MarketEvent[]> {
  try {
    const res = await fetch(`/api/news/fulltext`);
    if (!res.ok) throw new Error(`Scraper HTTP ${res.status}`);
    // Edge returns raw article payloads with headline + rawText + publishedAt.
    // We score them client-side with scoreArticle() for accurate priceBias/severity/supply/diplomacy.
    const raw = await res.json() as Array<{ id: string; headline: string; rawText: string; source: string; publishedAt: string; url?: string }>;
    return raw.map((item, idx) =>
      scoreArticle(item.headline, item.rawText ?? "", item.source ?? "", item.url ?? "", item.publishedAt ?? new Date().toISOString(), idx)
    );
  } catch (error) {
    console.error("RSS Extraction Error:", error);
    return [];
  }
}

function buildManualEvent(headline: string, summary: string, severity: number, supply: number, diplomacy: number): MarketEvent {
  const priceBias = Math.round(severity * 0.6 + supply * 0.5 - diplomacy * 0.8);
  return {
    id: `manual-${Date.now()}`,
    headline,
    summary,
    severity,
    supply,
    diplomacy,
    priceBias: clamp(priceBias, -100, 100),
    timestamp: new Date().toISOString(),
    source: "Analyst Note",
    tone: priceBias > 15 ? "bull" : priceBias < -15 ? "bear" : "neutral",
    origin: "manual"
  };
}

async function fetchBinanceOilMarkets(): Promise<any> {
  const res = await fetch("/api/binance/oil");
  return res.json();
}

async function fetchPolymarketMarkets(): Promise<any> {
  const res = await fetch("/api/polymarket/markets");
  return res.json();
}

async function fetchMaritimeHormuz(): Promise<any> {
  const res = await fetch("/api/maritime/hormuz");
  return res.json();
}

async function fetchTelegramFeed(): Promise<any> {
  const res = await fetch("/api/telegram/feed");
  return res.json();
}

async function fetchFacts(): Promise<any> {
  // Query all facts for the global dashboard view
  const res = await fetch("/api/intelligence/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      find: ["?e", "?a", "?v", "?tx"],
      where: [["?e", "?a", "?v", "?tx"]]
    })
  });
  return res.json();
}

async function requestGeminiAnalysis(events: MarketEvent[], signal: MarketSignal, binanceMarkets: any[], polymarketMarkets: any[]): Promise<GeminiAnalysis> {
  const res = await fetch("/api/gemini/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ events, signal, binanceMarkets, polymarketMarkets })
  });
  return res.json();
}

// --- Background Logic ---
function saveCachedFeed<T>(key: string, items: T[]): void {
  const payload = { fetchedAt: new Date().toISOString(), items };
  localStorage.setItem(key, JSON.stringify(payload));
}

function loadCachedFeed<T>(key: string): { fetchedAt: string, items: T[] } | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function hydrateFromCache(): void {
  const live = loadCachedFeed<MarketEvent>(LIVE_CACHE_KEY);
  const binance = loadCachedFeed<any>(BINANCE_CACHE_KEY);
  const polymarket = loadCachedFeed<any>(POLYMARKET_CACHE_KEY);
  const maritime = loadCachedFeed<any>(MARITIME_CACHE_KEY);
  const telegram = loadCachedFeed<any>(TELEGRAM_CACHE_KEY);

  const payload: any = {};
  if (live) {
    payload.liveEvents = live.items;
    payload.lastFetchedAt = new Date(live.fetchedAt);
    payload.liveStatus = "ready";
  }
  if (binance) {
    payload.binanceMarkets = binance.items;
    payload.binanceUpdatedAt = new Date(binance.fetchedAt);
    payload.binanceStatus = "ready";
  }
  if (polymarket) {
    payload.polymarketMarkets = polymarket.items;
    payload.polymarketUpdatedAt = new Date(polymarket.fetchedAt);
    payload.polymarketStatus = "ready";
  }
  if (maritime) {
    payload.maritimeIncidents = maritime.items;
    payload.maritimeUpdatedAt = new Date(maritime.fetchedAt);
    payload.maritimeStatus = "ready";
  }
  if (telegram) {
    payload.telegramPosts = telegram.items;
    payload.telegramUpdatedAt = new Date(telegram.fetchedAt);
    payload.telegramStatus = "ready";
  }

  if (Object.keys(payload).length > 0) {
    dispatch({ type: "HYDRATE_STATE", payload });
  }
}

// --- Rendering ---
function renderApp(): void {
  const combinedEvents = [...state.liveEvents, ...state.manualEvents];
  // Base signal from text and event scoring
  const baseSignal = computeMarketSignal(combinedEvents);
  // Enrich with live Binance price momentum and Polymarket geopolitical probabilities
  const signal = incorporateMarketData(baseSignal, state.binanceMarkets, state.polymarketMarkets);

  // Status indicators
  elements.newsStatus.textContent = state.liveStatus === "loading" ? "Updating news..." : 
                                   state.lastFetchedAt ? `Updated ${formatRelativeTime(state.lastFetchedAt)}` : "Live news";

  elements.binanceStatus.textContent = state.binanceStatus === "loading" ? "Updating tape..." :
                                      state.binanceUpdatedAt ? `Updated ${formatRelativeTime(state.binanceUpdatedAt)}` : "Binance tape";

  elements.polymarketStatus.textContent = state.polymarketStatus === "loading" ? "Updating odds..." :
                                         state.polymarketUpdatedAt ? `Updated ${formatRelativeTime(state.polymarketUpdatedAt)}` : "Polymarket odds";

  if (elements.maritimeStatus) {
    elements.maritimeStatus.textContent = state.maritimeStatus === "loading" ? "Scanning maritime feeds..." :
                                          state.maritimeUpdatedAt ? `Updated ${formatRelativeTime(state.maritimeUpdatedAt)}` : "Maritime intelligence";
  }

  if (elements.telegramStatus) {
    elements.telegramStatus.textContent = state.telegramStatus === "loading" ? "Scanning telegram feeds..." :
                                          state.telegramUpdatedAt ? `Updated ${formatRelativeTime(state.telegramUpdatedAt)}` : "Channel intelligence";
  }

  if (elements.factsStatus) {
    elements.factsStatus.textContent = state.factsStatus === "loading" ? "Synchronizing fact base..." :
                                       state.factsUpdatedAt ? `Updated ${formatRelativeTime(state.factsUpdatedAt)}` : "Evidence Bureau";
  }

  // Signal Card — use Gemini result if available, else compute locally from signal
  const analysis = state.analysisResult || {
    direction: signal.pressure > 18 ? "up" : signal.pressure < -18 ? "down" : "flat",
    verdict: signal.pressure > 18 ? "Escalation likely supports higher prices" : signal.pressure < -18 ? "Cooling headlines point to softer prices" : "Waiting for confirmation",
    confidence: signal.confidence,
    summary: signal.thesis,
    reasons: signal.bullets, watchItems: [], caveat: "", model: "Local model"
  };

  elements.signalBadge.textContent = analysis.direction === "up" ? "Bullish oil" : analysis.direction === "down" ? "Bearish oil" : "Balanced";
  elements.signalArrow.textContent = analysis.direction === "up" ? "↑" : analysis.direction === "down" ? "↓" : "→";
  elements.signalTitle.textContent = analysis.verdict;
  elements.signalConfidence.textContent = `${analysis.confidence}%`;
  elements.signalThesis.textContent = analysis.summary;

  // Scoreboard
  elements.escalationScore.textContent = signal.escalation.toString();
  elements.supplyScore.textContent = signal.supply.toString();
  elements.diplomacyScore.textContent = signal.diplomacy.toString();
  elements.pressureScore.textContent = formatSigned(signal.pressure);
  elements.pressureMeter.style.width = `${clamp(50 + signal.pressure / 2, 0, 100)}%`;

  // Feed & Lists
  elements.driverList.innerHTML = renderDrivers(signal.drivers);
  elements.feed.innerHTML = renderFeed(combinedEvents, state.facts);

  // Markets
  elements.binanceList.innerHTML = renderBinanceMarkets(state.binanceMarkets);
  elements.polymarketList.innerHTML = renderPolymarketMarkets(state.polymarketMarkets);
  elements.maritimeList.innerHTML = renderMaritimeIncidents(state.maritimeIncidents ?? []);
  elements.telegramList.innerHTML = renderTelegramPosts(state.telegramPosts ?? []);
  elements.factsList.innerHTML = renderFactsSummary(state.facts ?? []);

  // Analysis
  if (state.analysisResult) {
    elements.analysisVerdict.textContent = state.analysisResult.verdict;
    elements.analysisText.textContent = state.analysisResult.summary;
    elements.analysisPoints.innerHTML = state.analysisResult.reasons.map(r => `<li>${escapeHtml(r)}</li>`).join("");
    elements.analysisModel.textContent = state.analysisResult.model || GEMINI_MODEL_PATH;
  }
}

// --- Main Inits ---
async function refreshLiveNews() {
  dispatch({ type: "LIVE_NEWS_FETCH_START" });
  try {
    const articles = await fetchLiveNews();
    dispatch({ 
      type: "LIVE_NEWS_FETCH_SUCCESS", 
      payload: { events: articles, timestamp: new Date() } 
    });
    saveCachedFeed(LIVE_CACHE_KEY, articles);
  } catch (e) {
    dispatch({ type: "LIVE_NEWS_FETCH_ERROR", payload: (e as Error).message });
  }
}

async function refreshMarkets() {
  dispatch({ type: "MARKETS_FETCH_START" });
  try {
    const [b, p] = await Promise.all([fetchBinanceOilMarkets(), fetchPolymarketMarkets()]);
    dispatch({
      type: "MARKETS_FETCH_SUCCESS",
      payload: { binance: b, polymarket: p }
    });
    saveCachedFeed(BINANCE_CACHE_KEY, b.markets || []);
    saveCachedFeed(POLYMARKET_CACHE_KEY, p.markets || []);
  } catch (e) {
    dispatch({ type: "MARKETS_FETCH_ERROR", payload: (e as Error).message });
  }
}

elements.eventForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const event = buildManualEvent(elements.headlineInput.value, elements.summaryInput.value, Number(elements.severityInput.value), Number(elements.supplyInput.value), Number(elements.diplomacyInput.value));
  dispatch({ type: "MANUAL_EVENT_ADDED", payload: event });
});

elements.recalculateButton.addEventListener("click", refreshLiveNews);

elements.demoButton.addEventListener("click", async () => {
  const combinedEvents = [...state.liveEvents, ...state.manualEvents];
  const baseSignal = computeMarketSignal(combinedEvents);
  const signal = incorporateMarketData(baseSignal, state.binanceMarkets, state.polymarketMarkets);
  const prompt = elements.promptInput?.value?.trim() || "Analyze the current energy market situation and crude oil directional outlook.";
  dispatch({ type: "ANALYSIS_FETCH_START" });
  try {
    const result = await requestGeminiAnalysis(combinedEvents.slice(0, 6), signal, state.binanceMarkets, state.polymarketMarkets);
    dispatch({ type: "ANALYSIS_FETCH_SUCCESS", payload: result });
  } catch (e) {
    dispatch({ type: "ANALYSIS_FETCH_ERROR", payload: (e as Error).message });
  }
});

async function refreshMaritime() {
  if (elements.maritimeStatus) elements.maritimeStatus.textContent = "Scanning maritime feeds...";
  try {
    const data = await fetchMaritimeHormuz();
    dispatch({ type: "MARITIME_FETCH_SUCCESS", payload: { incidents: data.incidents ?? [], fetchedAt: data.fetchedAt } });
    saveCachedFeed(MARITIME_CACHE_KEY, data.incidents ?? []);
  } catch {
    dispatch({ type: "MARITIME_FETCH_ERROR", payload: "Maritime feed unavailable" });
  }
}

async function refreshTelegram() {
  if (elements.telegramStatus) elements.telegramStatus.textContent = "Scanning telegram feeds...";
  try {
    const data = await fetchTelegramFeed();
    dispatch({ type: "TELEGRAM_FETCH_SUCCESS", payload: { posts: data.posts ?? [], fetchedAt: data.fetchedAt } });
    saveCachedFeed(TELEGRAM_CACHE_KEY, data.posts ?? []);
  } catch {
    dispatch({ type: "TELEGRAM_FETCH_ERROR", payload: "Telegram feed unavailable" });
  }
}

async function refreshFacts() {
  dispatch({ type: "FACTS_FETCH_START" });
  try {
    const data = await fetchFacts();
    dispatch({ type: "FACTS_FETCH_SUCCESS", payload: { facts: data.results ?? [], fetchedAt: new Date().toISOString() } });
  } catch {
    dispatch({ type: "FACTS_FETCH_ERROR", payload: "Fact bureau offline" });
  }
}

hydrateFromCache();
refreshLiveNews();
refreshMarkets();
refreshMaritime();
refreshTelegram();
refreshFacts();

setInterval(refreshLiveNews, NEWS_REFRESH_MS);
setInterval(refreshMarkets, MARKET_REFRESH_MS);
setInterval(refreshMaritime, 5 * 60 * 1000);
setInterval(refreshTelegram, 5 * 60 * 1000);
setInterval(refreshFacts, 5 * 60 * 1000);
