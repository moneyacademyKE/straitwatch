import { describe, it, expect } from "vitest";
import { scoreArticle, computeMarketSignal, incorporateMarketData, recencyMultiplier } from "./transformers";
import { MarketEventSchema } from "./specs";

describe("Transformers", () => {
  describe("scoreArticle", () => {
    it("should score a bullish article correctly", () => {
      const article = {
        title: "Attack on oil tanker in Strait of Hormuz",
        description: "A major escalation in the region as a missile hit a crude tanker.",
        source: "Reuters",
        url: "https://reuters.com/123",
        publishedAt: new Date().toISOString()
      };

      const event = scoreArticle(
        article.title, 
        article.description, 
        article.source, 
        article.url, 
        article.publishedAt, 
        0
      );

      expect(event.tone).toBe("bull");
      expect(event.severity).toBeGreaterThan(50);
      expect(event.supply).toBeGreaterThan(50);
      expect(MarketEventSchema.safeParse(event).success).toBe(true);
    });

    it("should score a bearish/diplomatic article correctly", () => {
      const article = {
        title: "Ceasefire talks show signs of progress",
        description: "Mediators report progress in de-escalation negotiations.",
        source: "AP",
        url: "https://ap.com/123",
        publishedAt: new Date().toISOString()
      };

      const event = scoreArticle(
        article.title, 
        article.description, 
        article.source, 
        article.url, 
        article.publishedAt, 
        0
      );

      expect(event.tone).toBe("bear");
      expect(event.diplomacy).toBeGreaterThan(50);
    });

    // --- Negation Detection (NEW) ---
    it("should score 'Iran denies attack' lower than 'Iran launched attack'", () => {
      const now = new Date().toISOString();
      const denied = scoreArticle(
        "Iran denies any attack on tanker",
        "Iranian officials dismissed claims of an attack on a crude tanker.",
        "Reuters", "https://reuters.com/1", now, 0
      );
      const confirmed = scoreArticle(
        "Iran launches attack on tanker in Hormuz",
        "Missile strike confirmed on crude oil tanker transiting the Strait.",
        "Reuters", "https://reuters.com/2", now, 1
      );
      // Negated article must have lower escalation and lower priceBias
      expect(denied.severity).toBeLessThan(confirmed.severity);
      expect(denied.priceBias).toBeLessThan(confirmed.priceBias);
    });

    it("should not count 'no blockade' as a blockade signal", () => {
      const now = new Date().toISOString();
      const noBlockade = scoreArticle(
        "Officials confirm no blockade of the Strait of Hormuz",
        "Iran says it has no plans to impose a blockade on oil shipping.",
        "AP", "https://ap.com/3", now, 0
      );
      // escalation score for a negated blockade should be near baseline
      // (baseline severity = 20, a real blockade adds ~24 pts)
      // With negation, escalation should be low
      expect(noBlockade.severity).toBeLessThan(50);
    });
  });

  // --- Recency Decay (NEW) ---
  describe("recencyMultiplier", () => {
    it("returns 1.0 for articles published < 1 hour ago", () => {
      const recent = new Date(Date.now() - 30 * 60 * 1000).toISOString(); // 30 min ago
      expect(recencyMultiplier(recent)).toBe(1.0);
    });

    it("returns ≤ 0.85 for articles published 3 hours ago", () => {
      const older = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
      expect(recencyMultiplier(older)).toBeLessThanOrEqual(0.85);
    });

    it("returns ≤ 0.50 for articles published 4 days ago", () => {
      const old = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString();
      expect(recencyMultiplier(old)).toBeLessThanOrEqual(0.50);
    });
  });

  describe("computeMarketSignal", () => {
    it("should compute an upward signal for bullish events", () => {
      const events = [
        {
          id: "1",
          headline: "Major Strike",
          summary: "...",
          severity: 90,
          supply: 90,
          diplomacy: 10,
          priceBias: 80,
          timestamp: new Date().toISOString(),
          source: "test",
          tone: "bull" as const,
          origin: "live" as const
        }
      ];

      const signal = computeMarketSignal(events);
      expect(signal.direction).toBe("up");
      expect(signal.confidence).toBeGreaterThan(75);
    });

    it("should produce flat direction with zero events", () => {
      const signal = computeMarketSignal([]);
      expect(signal.direction).toBe("flat");
      expect(signal.confidence).toBeLessThan(65);
    });
  });

  // --- Market Data Incorporation (NEW) ---
  describe("incorporateMarketData", () => {
    const makeBaseSignal = (pressure: number) => ({
      escalation: 50,
      supply: 50,
      diplomacy: 20,
      pressure,
      confidence: 70,
      direction: (pressure > 18 ? "up" : pressure < -18 ? "down" : "flat") as "up" | "down" | "flat",
      thesis: "",
      drivers: [],
      bullets: []
    });

    it("Binance +3% price move reinforces a bullish direction", () => {
      const signal = makeBaseSignal(10); // near flat
      const binance = [
        { symbol: "CLUSDT", label: "Crude oil", lastPrice: 80, priceChangePercent: 3 },
        { symbol: "BZUSDT", label: "Brent crude", lastPrice: 83, priceChangePercent: 2.5 },
      ];
      const enriched = incorporateMarketData(signal, binance, []);
      // +2.75% avg × 3 = +8.25 pressure adj → 10 + 8 = 18, borderline → should tip to "up"
      expect(enriched.pressure).toBeGreaterThan(signal.pressure);
      expect(enriched.confidence).toBeGreaterThanOrEqual(signal.confidence);
    });

    it("High Polymarket Hormuz probability nudges pressure upward", () => {
      const signal = makeBaseSignal(5);
      const polymarkets = [
        {
          question: "Will Iran block the Strait of Hormuz this month?",
          primaryProbability: 0.72,
          liquidity: 100000
        }
      ];
      const enriched = incorporateMarketData(signal, [], polymarkets);
      // 0.72 - 0.5 = 0.22 × 30 = +6.6 → pressure should increase
      expect(enriched.pressure).toBeGreaterThan(signal.pressure);
    });

    it("Low Polymarket probability softens pressure", () => {
      const signal = makeBaseSignal(15);
      const polymarkets = [
        {
          question: "Will Iran block the Strait of Hormuz?",
          primaryProbability: 0.18, // low probability → bearish adjustment
          liquidity: 50000
        }
      ];
      const enriched = incorporateMarketData(signal, [], polymarkets);
      expect(enriched.pressure).toBeLessThan(signal.pressure);
    });

    it("Market data raises confidence when corroborating signal", () => {
      const signal = makeBaseSignal(30); // strongly up
      const binance = [{ symbol: "CLUSDT", label: "Crude", lastPrice: 85, priceChangePercent: 2 }];
      const polymarkets = [{ question: "Iran Hormuz closure?", primaryProbability: 0.65, liquidity: 80000 }];
      const enriched = incorporateMarketData(signal, binance, polymarkets);
      expect(enriched.confidence).toBeGreaterThan(signal.confidence);
    });

    it("Zod schema is satisfied by enriched signal", () => {
      const { MarketSignalSchema } = require("./specs");
      const signal = makeBaseSignal(20);
      const enriched = incorporateMarketData(signal, [], []);
      const result = MarketSignalSchema.safeParse(enriched);
      expect(result.success).toBe(true);
    });
  });
});
