import { MarketEvent, GeminiAnalysis } from "./specs";

export interface AppState {
  manualEvents: MarketEvent[];
  liveEvents: MarketEvent[];
  liveStatus: "idle" | "loading" | "ready" | "error";
  lastFetchedAt: Date | null;
  lastError: string | null;

  binanceStatus: "idle" | "loading" | "ready" | "error";
  binanceMarkets: any[];
  binanceError: string | null;
  binanceWarnings: string[];
  binanceUpdatedAt: Date | null;

  polymarketStatus: "idle" | "loading" | "ready" | "error";
  polymarketMarkets: any[];
  polymarketError: string | null;
  polymarketWarnings: string[];
  polymarketUpdatedAt: Date | null;

  maritimeStatus: "idle" | "loading" | "ready" | "error";
  maritimeIncidents: any[];
  maritimeUpdatedAt: Date | null;

  analysisStatus: "idle" | "loading" | "ready" | "error";
  analysisResult: GeminiAnalysis | null;
  analysisUpdatedAt: Date | null;
  analysisError: string | null;
  analysisRequestId: number;

  telegramStatus: "idle" | "loading" | "ready" | "error";
  telegramPosts: any[];
  telegramUpdatedAt: Date | null;

  factsStatus: "idle" | "loading" | "ready" | "error";
  facts: any[];
  factsUpdatedAt: Date | null;
}

export type AppAction =
  | { type: "LIVE_NEWS_FETCH_START" }
  | { type: "LIVE_NEWS_FETCH_SUCCESS"; payload: { events: MarketEvent[]; timestamp: Date } }
  | { type: "LIVE_NEWS_FETCH_ERROR"; payload: string }
  | { type: "MARKETS_FETCH_START" }
  | { type: "MARKETS_FETCH_SUCCESS"; payload: { binance: any; polymarket: any } }
  | { type: "MARKETS_FETCH_ERROR"; payload: string }
  | { type: "MANUAL_EVENT_ADDED"; payload: MarketEvent }
  | { type: "ANALYSIS_FETCH_START" }
  | { type: "ANALYSIS_FETCH_SUCCESS"; payload: GeminiAnalysis }
  | { type: "ANALYSIS_FETCH_ERROR"; payload: string }
  | { type: "MARITIME_FETCH_SUCCESS"; payload: { incidents: any[]; fetchedAt: string } }
  | { type: "MARITIME_FETCH_ERROR"; payload: string }
  | { type: "TELEGRAM_FETCH_START" }
  | { type: "TELEGRAM_FETCH_SUCCESS"; payload: { posts: any[]; fetchedAt: string } }
  | { type: "TELEGRAM_FETCH_ERROR"; payload: string }
  | { type: "FACTS_FETCH_START" }
  | { type: "FACTS_FETCH_SUCCESS"; payload: { facts: any[]; fetchedAt: string } }
  | { type: "FACTS_FETCH_ERROR"; payload: string }
  | { type: "HYDRATE_STATE"; payload: Partial<AppState> };

export function getInitialState(): AppState {
  return {
    manualEvents: [],
    liveEvents: [],
    liveStatus: "idle",
    lastFetchedAt: null,
    lastError: null,

    binanceStatus: "idle",
    binanceMarkets: [],
    binanceError: null,
    binanceWarnings: [],
    binanceUpdatedAt: null,

    polymarketStatus: "idle",
    polymarketMarkets: [],
    polymarketError: null,
    polymarketWarnings: [],
    polymarketUpdatedAt: null,

    maritimeStatus: "idle",
    maritimeIncidents: [],
    maritimeUpdatedAt: null,

    analysisStatus: "idle",
    analysisError: null,
    analysisRequestId: 0,

    telegramStatus: "idle",
    telegramPosts: [],
    telegramUpdatedAt: null,

    factsStatus: "idle",
    facts: [],
    factsUpdatedAt: null,
  };
}

export function reduce(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "LIVE_NEWS_FETCH_START":
      return { ...state, liveStatus: "loading", lastError: null };
    case "LIVE_NEWS_FETCH_SUCCESS":
      return { 
        ...state, 
        liveStatus: "ready", 
        liveEvents: action.payload.events, 
        lastFetchedAt: action.payload.timestamp 
      };
    case "LIVE_NEWS_FETCH_ERROR":
      return { ...state, liveStatus: "error", lastError: action.payload };

    case "FACTS_FETCH_START":
      return { ...state, factsStatus: "loading" };
    case "FACTS_FETCH_SUCCESS":
      return { 
        ...state, 
        factsStatus: "ready", 
        facts: action.payload.facts, 
        factsUpdatedAt: new Date(action.payload.fetchedAt || Date.now()) 
      };
    case "FACTS_FETCH_ERROR":
      return { ...state, factsStatus: "error" };

    case "MARKETS_FETCH_START":
      return { 
        ...state, 
        binanceStatus: "loading", 
        polymarketStatus: "loading",
        binanceError: null,
        polymarketError: null
      };
    case "MARKETS_FETCH_SUCCESS":
      return {
        ...state,
        binanceStatus: "ready",
        binanceMarkets: action.payload.binance.markets || [],
        binanceUpdatedAt: new Date(action.payload.binance.fetchedAt || Date.now()),
        polymarketStatus: "ready",
        polymarketMarkets: action.payload.polymarket.markets || [],
        polymarketUpdatedAt: new Date(action.payload.polymarket.fetchedAt || Date.now())
      };
    case "MARKETS_FETCH_ERROR":
      return {
        ...state,
        binanceStatus: "error",
        polymarketStatus: "error",
        binanceError: action.payload,
        polymarketError: action.payload
      };

    case "MANUAL_EVENT_ADDED":
      return { ...state, manualEvents: [action.payload, ...state.manualEvents] };

    case "ANALYSIS_FETCH_START":
      return { ...state, analysisStatus: "loading", analysisError: null, analysisRequestId: state.analysisRequestId + 1 };
    case "ANALYSIS_FETCH_SUCCESS":
      return { ...state, analysisStatus: "ready", analysisResult: action.payload, analysisUpdatedAt: new Date() };
    case "ANALYSIS_FETCH_ERROR":
      return { ...state, analysisStatus: "error", analysisError: action.payload };

    case "MARITIME_FETCH_SUCCESS":
      return { ...state, maritimeStatus: "ready", maritimeIncidents: action.payload.incidents, maritimeUpdatedAt: new Date(action.payload.fetchedAt || Date.now()) };
    case "MARITIME_FETCH_ERROR":
      return { ...state, maritimeStatus: "error" };

    case "TELEGRAM_FETCH_START":
      return { ...state, telegramStatus: "loading" };
    case "TELEGRAM_FETCH_SUCCESS":
      return { 
        ...state, 
        telegramStatus: "ready", 
        telegramPosts: action.payload.posts, 
        telegramUpdatedAt: new Date(action.payload.fetchedAt || Date.now()) 
      };
    case "TELEGRAM_FETCH_ERROR":
      return { ...state, telegramStatus: "error" };

    case "HYDRATE_STATE":
      return { ...state, ...action.payload };

    default:
      return state;
  }
}
