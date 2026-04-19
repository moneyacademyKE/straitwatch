# StraitWatch Signal Accuracy — Learnings

## Date: 2026-04-19

## Problem
The directional signal (`up` / `down` / `flat`) was systematically inaccurate due to 8 layered gaps
spanning the Edge worker, domain transformers, and application orchestration.

## Root Causes Discovered

### 1. Hardcoded Edge Scores (Critical)
The edge worker `handleNewsFullText` sent `severity:50, supply:30, diplomacy:20` for **every** live
article regardless of content. This meant `computeMarketSignal()` was operating on constant noise,
not actual article semantics.

**Fix:** Worker now returns `rawText` (scraped body or description), and the frontend calls
`scoreArticle(headline, rawText, ...)` to compute real scores from article content.

### 2. No Negation Detection (High)
`scoreText()` was a simple `.includes()` check. "Iran **denies** attack" scored identically to
"Iran **launches** attack". The model had no concept of contradiction.

**Fix:** `isNegated()` looks 50 chars before each match for negation phrases (`no`, `not`,
`denied`, `rejected`, `dismissed`, etc.). Negated hits contribute −0.6× weight instead of +weight.

### 3. No Recency Decay (High)
`weightedAverage()` applied a mild fixed recency weight per index position, not based on actual
timestamp. A 4-day-old article weighted the same as a breaking headline.

**Fix:** `recencyMultiplier(publishedAt)` applies exponential decay:
- < 1h → 1.00, < 6h → 0.85, < 24h → 0.70, < 72h → 0.50, older → 0.28

### 4. Market Data Not Used in Signal (High)
Binance price momentum and Polymarket prediction probabilities were fetched, displayed in the UI,
but **never incorporated into signal math**. $100M+ in prediction market signal was siloed.

**Fix:** `incorporateMarketData(signal, binanceMarkets, polymarketMarkets)` pure function:
- Binance 24h % change avg → ±20 pressure adjustment (1% = 3pts)
- Polymarket Hormuz/Iran probability → ±15 pressure (liquidity-weighted)
- Each market data source adds +4 confidence bonus

### 5. Flat Zone Too Tight (±12) (Medium)
The ±12 threshold for flat caused constant noise-driven flips from minor headlines.

**Fix:** Widened to ±18. Market data can now confirm or tip borderline readings.

### 6. Confidence Floor Too High (Medium)
Confidence was always 55–96 regardless of event count. Empty feed = ~58% confidence; wrong.

**Fix:** Sparsity penalty: < 3 events → −8; < 6 events → −4. Clamped floor to 50%.

### 7. Gemini Prompt Missing Market Context (Medium)
The LLM was asked to reason about oil direction without knowing current futures prices or
prediction market odds — the two most authoritative signals available.

**Fix:** Gemini prompt now includes a formatted Binance context string and Polymarket probability
summary. Instruction updated to explicitly use these as "hard market evidence."

## Architecture Insight (Rich Hickey)
The core error was **complecting** the ETL (scraping) with scoring. The Edge worker was doing
scoring by emitting static numbers, while the domain logic for scoring lived in `transformers.ts`.
The fix decouples them: Edge = raw text collection; Domain = semantic scoring; App = composition.

## Test Coverage
All 20 tests pass including:
- Negation detection (denied attack < confirmed attack)
- No-blockade test (negation doesn't inflate escalation)
- Recency multiplier correctness at 3 time ranges
- Empty event pool → flat/low-confidence
- Binance +3% → pressure increase
- High/low Polymarket probability → pressure adjustments
- Zod schema validation of enriched signal

## Files Changed
- `src/domain/transformers.ts` — complete upgrade
- `src/worker.ts` — raw text payload + Gemini enrichment
- `src/main.ts` — scoreArticle on client, incorporateMarketData, Gemini market args
- `src/domain/specs.test.ts` — 11 new accuracy tests
