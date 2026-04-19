import { describe, it, expect } from "bun:test";
import { factToOps, SW_SCHEMA } from "./facts";

describe("Fact Transformation", () => {
  it("converts extracted JSON into valid TxOps", () => {
    const mockFact = {
      id: "test-url",
      headline: "Iran seizes tanker",
      severity: 85,
      source: "Reuters",
      actor: "Iran",
      action: "Seizure",
      sentiment: 0.8,
      signal: "bullish" as const,
      timestamp: "2026-04-19T20:00:00Z"
    };

    const ops = factToOps(mockFact);
    
    expect(ops).toHaveLength(8);
    // Verify a few specifically
    const headlineOp = ops.find(o => o.a === SW_SCHEMA.HEADLINE);
    expect(headlineOp?.e).toBe("test-url");
    expect((headlineOp?.v as any).Str).toBe("Iran seizes tanker");

    const severityOp = ops.find(o => o.a === SW_SCHEMA.SEVERITY);
    expect((severityOp?.v as any).Float).toBe(85);
  });
});
