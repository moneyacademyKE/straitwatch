# StraitWatch Engineering Learnings

## 2026-04-19: Durable Geopolitical Intelligence (AaronDB + KV)

### 🧠 The Intelligence Gap
Passive news aggregation (JSON blobs) is "easy" but complex (tangled data). To reach a higher state of intelligence, we migrated to a **Fact-Based Architecture**.

### 💡 Key Learnings
- **Stateless Datalog**: You can rehydrate a pure logic engine (AaronDB) from D1 on every sub-millisecond request without perceptible latency, provided you limit rehydration to the "Fresh Working Set" (recent facts).
- **Durable Caching (KV vs Cache API)**: The standard Cloudflare Cache API is an "opportunistic" tier. For critical intelligence feeds (Markets, Strait Status), **KV is superior** because it provides global consistency and durability that survives edge cache evictions.
- **EAVT as the Universal Domain**: Representing geopolitical events as `:sw/actor`, `:sw/action`, and `:sw/sentiment` allows for cross-source correlation that raw JSON can never achieve.

---

## Rich Hickey Architecture
- **Simplicity vs Ease**: The original prototype was "easy" (everything in one file) but "complected" (logic mixed with DOM). The refactor moved toward "simple" (separated, composable parts).
- **Data as Reality**: Treatingheadlines and price data as immutable "Facts" allowed for a deterministic "Signal" calculation.
- **Zod for Verification**: Runtime schemas provide the "Rich Hickey Certification" of data integrity.
- **Pure State Reducer**: Replacing implicit DOM state mutations with a centralized, immutable `reduce(state, action)` function guarantees exact traceability between I/O boundaries ("Imperative Shell") and data transformations ("Functional Core").

## Geopolitical Monitoring
- **Prompt Engineering**: Gemini 3.1 Flash Lite excels at summarizing complex directional signals when grounded in structured data.
- **Latency vs Accuracy**: Polling for news (5m) is sufficient for a "Situational Awareness" dashboard, but market pricing (1m) needs closer tracking.
- **Headless Curation**: Migrating from unstructured RSS public feeds to a headless curation layer (e.g., Jira REST API v3) creates a powerful verification buffer. Analysts assign explicit domain schema weights (severity, diplomacy) to tickets, ensuring the Functional Core processes high-fidelity facts over noisy web sentiment.

## Technical Stack
- **Bun/Vite**: Ideal for rapid development of static clients.
- **Edge-Native Cloudflare Functions**: Porting all backend server logic (`vite.config.ts` middlewares) into `functions/api/...` adheres perfectly to Rich Hickey boundaries (Pure `Request` -> `Response`), enforcing V8 isolate compatibility and zero-latency production proxying.
- **OKLCH**: Essential for precise control over color alerts (Bull/Bear) across different display types.
- **Pure Projections**: Transitioning from messy inline `innerHTML` generation inside `main.ts` to `src/view/templates.ts` eliminated dropped UI elements. Generating HTML via decoupled deterministic functions (`Data -> String`) guarantees visual fidelity matches backend signal data.
