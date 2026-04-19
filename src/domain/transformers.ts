import { 
  MarketEvent, 
  MarketSignal, 
  Direction, 
  Tone,
  MarketEventSchema,
  DirectionSchema
} from "./specs";

// ==== Utilities ====

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${Math.round(value)}`;
}

function toTone(priceBias: number): Tone {
  if (priceBias > 18) return "bull";
  if (priceBias < -18) return "bear";
  return "neutral";
}

// ==== Negation Detection ====
// Checks a window of 6 words before the matched term for classic negation phrases.
// Returns true if the match is negated and should be reversed.
const NEGATION_PHRASES = ["no ", "not ", "deny ", "denies ", "denied ", "reject ", "rejects ", "rejected ", "dismiss ", "dismisses ", "dismissed ", "false ", "without ", "avoiding ", "avoid "];

function isNegated(text: string, matchIndex: number): boolean {
  // Look at up to 50 chars before the match for negation words
  const window = text.slice(Math.max(0, matchIndex - 50), matchIndex).toLowerCase();
  return NEGATION_PHRASES.some(neg => window.includes(neg));
}

// ==== Weighted Keyword Scorer with Negation ====
// Each unique term match contributes its weight. Multiple occurrences are log-scaled (cap 3).
// Negated matches subtract 60% of their weight instead of adding.
function scoreText(text: string, terms: Record<string, number>): number {
  let score = 0;
  const lowerText = text.toLowerCase();

  for (const [term, weight] of Object.entries(terms)) {
    const lowerTerm = term.toLowerCase();
    let occurrences = 0;
    let negatedOccurrences = 0;

    let searchFrom = 0;
    while (true) {
      const idx = lowerText.indexOf(lowerTerm, searchFrom);
      if (idx === -1) break;

      if (isNegated(lowerText, idx)) {
        negatedOccurrences++;
      } else {
        occurrences++;
      }
      searchFrom = idx + lowerTerm.length;
    }

    // Log-scale occurrences: 1→1.0, 2→1.58, 3+→1.89 (diminishing returns)
    const scaledPositive = occurrences > 0 ? (1 + Math.log2(Math.min(occurrences, 3))) : 0;
    // Negated hits reverse at 60% strength (they partially cancel the signal)
    const scaledNegative = negatedOccurrences > 0 ? (1 + Math.log2(Math.min(negatedOccurrences, 3))) * 0.6 : 0;

    score += weight * (scaledPositive - scaledNegative);
  }

  return Math.max(0, score);
}

// ==== Recency Decay ====
// Exponential decay: the older an article, the less weight it gets.
// < 1 h   → 1.00
// < 6 h   → 0.85
// < 24 h  → 0.70
// < 72 h  → 0.50
// older   → 0.28
export function recencyMultiplier(publishedAt: string): number {
  const ageMs = Date.now() - new Date(publishedAt).getTime();
  const ageHours = ageMs / (1000 * 60 * 60);
  if (ageHours < 1)   return 1.00;
  if (ageHours < 6)   return 0.85;
  if (ageHours < 24)  return 0.70;
  if (ageHours < 72)  return 0.50;
  return 0.28;
}

// ==== Article Scorer ====

export function scoreArticle(
  title: string, 
  description: string, 
  source: string, 
  url: string, 
  publishedAt: string, 
  index: number
): MarketEvent {
  const text = `${title} ${description}`;

  const escalationScore = scoreText(text, {
    attack: 18, attacks: 18, strike: 16, strikes: 16, missile: 14, missiles: 14,
    drone: 12, drones: 12, retaliation: 18, war: 14, explosion: 12, sabotage: 14,
    blockade: 22, threaten: 10, threatens: 10, hormuz: 22, sanctions: 12,
    terminal: 10, refinery: 12, export: 10, shipping: 11, tanker: 11,
    seizure: 16, seized: 16, intercept: 14, intercepted: 14, naval: 12
  });

  const supplyScore = scoreText(text, {
    oil: 8, crude: 10, tanker: 14, tankers: 14, shipping: 14, freight: 10,
    port: 12, refinery: 15, export: 16, pipeline: 16, disruption: 18,
    shortage: 14, blockade: 18, spillover: 12, gulf: 12, opec: 14,
    "production cut": 18, quota: 12, "output cut": 18, "supply cut": 18
  });

  const diplomacyScore = scoreText(text, {
    talks: 14, talk: 10, ceasefire: 24, deal: 14, negotiations: 20,
    negotiation: 20, diplomacy: 18, mediator: 12, mediation: 12, truce: 20,
    agreement: 18, calm: 10, easing: 10, deescalation: 22, "de-escalation": 22,
    relief: 10, backchannel: 12, withdraw: 14, "stand down": 18, released: 12
  });

  // Pressure: escalation + supply disruption - diplomatic relief
  const priceBias = clamp(
    Math.round(escalationScore * 0.75 + supplyScore * 0.85 - diplomacyScore * 1.1),
    -100,
    100
  );

  const severity = clamp(Math.round(20 + escalationScore * 1.1), 0, 100);
  const supply = clamp(Math.round(18 + supplyScore * 1.1), 0, 100);
  const diplomacy = clamp(Math.round(14 + diplomacyScore * 1.2), 0, 100);

  return MarketEventSchema.parse({
    id: `live-${index}-${Date.now()}`,
    headline: title,
    summary: description || `Live coverage from ${source}.`,
    severity,
    supply,
    diplomacy,
    priceBias,
    timestamp: publishedAt,
    source,
    url,
    tone: toTone(priceBias),
    origin: "live"
  });
}

// ==== Weighted Average with Recency Decay ====

function weightedAverage(events: MarketEvent[], project: (event: MarketEvent) => number): number {
  if (events.length === 0) return 0;

  let total = 0;
  let weight = 0;

  for (const event of events) {
    // Recency: multiply by timestamp decay
    const decay = recencyMultiplier(event.timestamp);
    // Source weight: live events with real URLs are more trustworthy than manual baselines
    const sourceWeight = event.origin === "live" ? 1.15 : 1.0;
    const combinedWeight = decay * sourceWeight;

    total += project(event) * combinedWeight;
    weight += combinedWeight;
  }

  return weight === 0 ? 0 : total / weight;
}

// ==== Market Data Incorporation ====
// Pure function — takes a computed signal and enriches pressure + confidence
// using live Binance (price momentum) and Polymarket (geopolitical probability) data.
export function incorporateMarketData(
  signal: MarketSignal,
  binanceMarkets: any[],
  polymarketMarkets: any[]
): MarketSignal {
  let pressureAdj = signal.pressure;
  let confidenceBonus = 0;
  let marketDataPoints = 0;

  // --- Binance momentum ---
  // Average price-change % of CL (crude) and BZ (brent) over 24h.
  // If markets are moving +2%, the signal leans bullish; -2% leans bearish.
  const oilSymbols = ["CLUSDT", "BZUSDT"];
  const oilMarkets = binanceMarkets.filter(m => oilSymbols.includes(m.symbol));
  if (oilMarkets.length > 0) {
    const avgPct = oilMarkets.reduce((sum: number, m: any) => {
      const pct = typeof m.priceChangePercent === "number" ? m.priceChangePercent : 0;
      return sum + pct;
    }, 0) / oilMarkets.length;

    // Scale: 1% market move → 3 pressure points (moderate influence)
    pressureAdj += clamp(avgPct * 3, -20, 20);
    confidenceBonus += 4; // live price data raises confidence
    marketDataPoints++;
  }

  // --- Polymarket geopolitical probability ---
  // If any Hormuz/Iran market has probability > 0.55, that's a confirmed elevated risk signal.
  // Probability 0–1 → map to ±15 pressure contribution.
  const riskMarkets = polymarketMarkets.filter((m: any) => 
    /hormuz|iran|strait|tanker/i.test(m.question ?? "")
  );
  if (riskMarkets.length > 0) {
    // Weighted by liquidity — highest-liquidity market is most reliable
    const totalLiquidity = riskMarkets.reduce((sum: number, m: any) => sum + (m.liquidity ?? 0), 0);
    const weightedProb = totalLiquidity > 0
      ? riskMarkets.reduce((sum: number, m: any) => sum + (m.primaryProbability ?? 0.5) * (m.liquidity ?? 0), 0) / totalLiquidity
      : riskMarkets[0].primaryProbability ?? 0.5;

    // Neutral = 0.5 → zero adjustment. 0.7 → +4.5 pressure, 0.3 → -4.5 pressure
    const probAdj = (weightedProb - 0.5) * 30;
    pressureAdj += clamp(probAdj, -15, 15);
    confidenceBonus += 4;
    marketDataPoints++;
  }

  const adjustedPressure = clamp(Math.round(pressureAdj), -100, 100);

  // Wider flat zone (±18) reduces noise-driven flips
  const direction: Direction = adjustedPressure > 18 ? "up" : adjustedPressure < -18 ? "down" : "flat";

  // Confidence: based on pressure magnitude + event count + market data quality
  const eventCountFactor = clamp(signal.escalation > 0 || signal.supply > 0 ? 0 : -8, -8, 0);
  const adjustedConfidence = clamp(
    Math.round(58 + Math.abs(adjustedPressure) * 0.42 + confidenceBonus + eventCountFactor),
    50,
    96
  );

  return {
    ...signal,
    pressure: adjustedPressure,
    direction,
    confidence: adjustedConfidence
  };
}

// ==== Primary Signal Computation ====

export function computeMarketSignal(events: MarketEvent[]): MarketSignal {
  const escalation = Math.round(weightedAverage(events, (event) => event.severity));
  const supply = Math.round(weightedAverage(events, (event) => event.supply));
  const diplomacy = Math.round(weightedAverage(events, (event) => event.diplomacy));
  const pressure = Math.round(weightedAverage(events, (event) => event.priceBias));

  // Wider flat zone (±18) — market data incorporation can narrow/confirm later
  const direction: Direction = pressure > 18 ? "up" : pressure < -18 ? "down" : "flat";

  // Penalise confidence when event pool is sparse
  const sparsityPenalty = events.length < 3 ? -8 : events.length < 6 ? -4 : 0;
  const confidence = clamp(Math.round(58 + Math.abs(pressure) * 0.42 + sparsityPenalty), 50, 96);

  const primary = events[0];
  const secondary = events.find((event) => event.origin === "live" && event.id !== primary?.id) ?? events[1];

  const thesis =
    direction === "up"
      ? primary
        ? `Latest coverage leans bullish for oil because "${primary.headline}" is lifting disruption risk faster than diplomacy can cool it.`
        : "The blend of escalation and shipping pressure is leaning bullish for oil."
      : direction === "down"
        ? primary
          ? `The signal is softening because "${primary.headline}" is calming the market faster than new escalation can reprice it.`
          : "The blend of de-escalation and relief is leaning bearish for oil."
        : "The market is balanced for now, with disruption fears and diplomatic relief offsetting each other.";

  const drivers = [
    {
      label: primary ? "Latest live catalyst" : "Baseline catalyst",
      detail: primary
        ? `${primary.headline} · ${primary.source}`
        : "Waiting for the first live headline to arrive.",
      impact: formatSigned(primary?.priceBias ?? pressure),
      tone: primary ? primary.tone : toTone(pressure)
    },
    {
      label: "Shipping and supply route pressure",
      detail: "Strait of Hormuz, tanker routing, and export infrastructure remain the quickest oil-price transmission channels.",
      impact: formatSigned(Math.round(supply * 0.4)),
      tone: "bull" as Tone
    },
    {
      label: "Diplomatic offset",
      detail: secondary
        ? secondary.headline
        : "Negotiation headlines can cool the disruption premium when they start to dominate coverage.",
      impact: formatSigned(-Math.round(diplomacy * 0.35)),
      tone: "bear" as Tone
    }
  ];

  const bullets = [
    primary
      ? `Lead headline: ${primary.headline}`
      : "Lead headline: no live story yet, so the model is using analyst baseline scenarios.",
    direction === "up"
      ? "Pressure is positive because escalation and supply risk outweigh the current diplomatic offset."
      : direction === "down"
        ? "Pressure is negative because easing headlines are suppressing the disruption premium."
        : "Pressure is near neutral because the market has not chosen a side yet.",
    secondary
      ? `Counter-signal: ${secondary.headline}`
      : "Counter-signal: manual inputs still anchor the directional call between live refreshes."
  ];

  return {
    escalation,
    supply,
    diplomacy,
    pressure,
    confidence,
    direction,
    thesis,
    drivers,
    bullets
  };
}
