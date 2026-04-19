# Pattern: Layered Signal Accuracy

## Context
Edge-native intelligence dashboards that combine NLP scoring, market data, and LLM analysis.

## Problem
A single directional signal (`up`/`down`/`flat`) that blends heterogeneous data sources (RSS text,
market prices, prediction odds, LLM judgment) will drift into noise if any layer's contribution is
hardcoded, unweighted, or disconnected from the others.

## Pattern: Decoupled ETL + Client Scoring + Market Enrichment

```
Edge Worker (ETL)         Domain (Scoring)          App (Composition)
──────────────────        ─────────────────         ─────────────────
Fetch raw articles   →    scoreArticle(text)    →   computeMarketSignal()
Return rawText            semantic NLP scoring       weighted avg w/ decay
(no scores)                                          
                          recencyMultiplier()    →   incorporateMarketData()
                          timestamp → weight         Binance Δ% + Polymarket P
                                                     → adjusted pressure + confidence
                          negation detection         
                          "denies X" ≠ "X"       →   Gemini prompt(
                                                       signal + prices + odds
                                                     )
```

## Rules

1. **Never emit scores from the ETL layer.** The ETL does one thing: collect raw text.
   Scoring is a domain concern and belongs in domain functions.

2. **Weighted average over time, not position.** Use timestamp-based decay, not index-based.
   Break news from 15 minutes ago matters more than analysis from 4 days ago.

3. **Negation is part of semantics.** A keyword scoring function that cannot handle negation
   is a liability. Check a window before each match for `no`, `not`, `denied`, `dismissed`.

4. **Market data is not decoration.** If you have live price momentum (Binance) and
   geopolitical probabilities (Polymarket), they must enter the signal math, not just the UI.

5. **Widen the neutral zone proportional to noise level.** Tight thresholds (±12) cause
   constant direction flips. Widen to ±18 and let corroborating market data confirm.

6. **Confidence must reflect data quality.** Penalise sparse event pools. Reward market
   data corroboration. Never let confidence floor above 50% on an empty feed.

7. **LLM prompts need market context.** Language models cannot reason accurately about
   oil direction without knowing current futures prices and prediction odds. Pass them explicitly.

## Complexity vs. Utility

| Addition | Lines | Utility |
|----------|-------|---------|
| Negation detection | +25 | Eliminates false positives on denial/dismissal headlines |
| Recency decay | +15 | Breaking news weighted correctly vs stale analysis |
| Market incorporation | +45 | $100M prediction market signal enters math |
| Wider flat zone | +1 | Reduces noise flips dramatically |
| Sparsity penalty | +3 | Honest confidence on empty feed |
| Gemini enrichment | +20 | LLM reasoning grounded in live price/probability data |

Total overhead: ~110 lines. Payoff: signal accuracy across all conditions.

## Anti-patterns Avoided
- ❌ Static scores from ETL layer (fake precision)
- ❌ Binary keyword matching without negation (polarity errors)
- ❌ Index-based recency (doesn't reflect real time gaps)
- ❌ Market data siloed to UI only (wasted signal)
- ❌ LLM prompt without quantitative market anchors (hallucination risk)
