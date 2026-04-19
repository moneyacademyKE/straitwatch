import { insert_eavt, insert_aevt, Str, Float, Int, TxOp } from "@criticalinsight/aarondb-edge";
import { z } from "zod";

/**
 * StraitWatch Geopolitical Fact Schema
 * Attributes are namespaced as ':sw/...' to avoid collisions in the shared aaronclawdb.
 */
export const SW_SCHEMA = {
  HEADLINE: ":sw/headline",
  SEVERITY: ":sw/severity",
  SOURCE: ":sw/source",
  ACTOR: ":sw/actor",
  ACTION: ":sw/action",
  TIMESTAMP: ":sw/timestamp",
  SENTIMENT: ":sw/sentiment",
  SIGNAL: ":sw/signal", // "bullish", "bearish", "neutral"
};

/**
 * Zod schema for fact extraction from Gemini.
 * Gemini will be prompted to output a JSON array matching this.
 */
export const ExtractedFactSchema = z.object({
  id: z.string().describe("Unique identifier, usually the URL or a hash of the headline"),
  headline: z.string(),
  severity: z.number().min(0).max(100),
  source: z.string(),
  actor: z.string().describe("The primary country or group involved, e.g. Iran, USA, IRGC, OPEC"),
  action: z.string().describe("What happened, e.g. Strike, Threat, Seizure, Sanction, Diplomacy"),
  sentiment: z.number().describe("-1.0 (very bearish oil) to 1.0 (very bullish oil)"),
  signal: z.enum(["bullish", "bearish", "neutral"]),
  timestamp: z.string().describe("ISO timestamp"),
});

export type ExtractedFact = z.infer<typeof ExtractedFactSchema>;

/**
 * Converts a structured fact into a set of EAVT insertions.
 * EAVT: Entity, Attribute, Value, Timestamp (Transaction)
 */
export function factToOps(fact: ExtractedFact): TxOp[] {
  const e = fact.id;
  const t = new Date(fact.timestamp).getTime();

  return [
    insert_eavt(e, SW_SCHEMA.HEADLINE, new Str(fact.headline)),
    insert_eavt(e, SW_SCHEMA.SEVERITY, new Float(fact.severity)),
    insert_eavt(e, SW_SCHEMA.SOURCE, new Str(fact.source)),
    insert_eavt(e, SW_SCHEMA.ACTOR, new Str(fact.actor)),
    insert_eavt(e, SW_SCHEMA.ACTION, new Str(fact.action)),
    insert_eavt(e, SW_SCHEMA.SENTIMENT, new Float(fact.sentiment)),
    insert_eavt(e, SW_SCHEMA.SIGNAL, new Str(fact.signal)),
    insert_eavt(e, SW_SCHEMA.TIMESTAMP, new Int(t)),
  ];
}
