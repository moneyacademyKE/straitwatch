import { z } from "zod";

export const DirectionSchema = z.enum(["up", "down", "flat"]);
export const ToneSchema = z.enum(["bull", "bear", "neutral"]);
export const OriginSchema = z.enum(["live", "manual"]);

export const MarketEventSchema = z.object({
  id: z.string(),
  headline: z.string().min(1),
  summary: z.string(),
  severity: z.number().min(0).max(100),
  supply: z.number().min(0).max(100),
  diplomacy: z.number().min(0).max(100),
  priceBias: z.number().min(-100).max(100),
  timestamp: z.string(),
  source: z.string(),
  url: z.string().url().optional(),
  tone: ToneSchema,
  origin: OriginSchema,
});

export const MarketSignalSchema = z.object({
  escalation: z.number().min(0).max(100),
  supply: z.number().min(0).max(100),
  diplomacy: z.number().min(0).max(100),
  pressure: z.number().min(-100).max(100),
  confidence: z.number().min(0).max(100),
  direction: DirectionSchema,
  thesis: z.string(),
  drivers: z.array(z.object({
    label: z.string(),
    detail: z.string(),
    impact: z.string(),
    tone: ToneSchema,
  })),
  bullets: z.array(z.string()),
});

export type Direction = z.infer<typeof DirectionSchema>;
export type Tone = z.infer<typeof ToneSchema>;
export type Origin = z.infer<typeof OriginSchema>;
export type MarketEvent = z.infer<typeof MarketEventSchema>;
export type MarketSignal = z.infer<typeof MarketSignalSchema>;
export type Driver = MarketSignal["drivers"][number];

export interface GeminiAnalysis {
  direction: Direction;
  verdict: string;
  confidence: number;
  summary: string;
  reasons: string[];
  watchItems: string[];
  caveat: string;
  model: string;
}
