# StraitWatch Geopolitical Analysis Patterns

## 🏛️ Pure Logic Edge (AaronDB / Datalog Pattern)
Instead of hardcoding "If-Else" rules for geopolitical severity, represent the world as a Datalog fact base asserted at the Edge.

- **Storage**: Cloudflare D1 (`facts` table).
- **Engine**: `@criticalinsight/aarondb-edge`.
- **Flow**: `Scrape -> Gemini Fact Extraction -> D1 Transaction -> Edge Rehydration -> Datalog Query`.
- **Hickey Check**: De-complects "Knowledge" (the Fact Base) from "Processing" (the Worker logic). Facts are immutable EAVT triples.

## 🧊 Durable Edge Cache (KV Projection Pattern)
Replace opportunistic edge caches with durable KV projections to ensure global "Situation Room" consistency.

- **Problem**: The standard Cache API is ephemeral and local to an edge node. For critical intelligence, inconsistent data across nodes creates "reality friction."
- **Solution**: Use Cloudflare KV as the primary cache store for structured API responses.
- **Pattern**: `GET -> KV Check -> MISS -> Fetch/Scrape -> KV PUT (with TTL) -> Respond`.
- **Benefit**: Guarantees that every analyst across the globe sees the exact same "Strategic Reality" at any given second.

---

## Pure State Reducer (Functional Core, Imperative Shell)
**Problem**: Even with separated View logic, application shell files (e.g. `main.ts`) often become "complected" with implicit state mutation and async I/O bugs tightly coupled to user interactions.
**Solution**:
1. Define a heavily typed `Action` union representing discrete system intents or I/O outcomes.
2. Build a pure `reduce(state, action)` function that transitions old state to new, immutable state.
3. The entry point ("Imperative Shell") only `dispatches` facts and manages bridging API boundaries, completely shedding mutating mechanics.

## Decomplecting Domain Logic
**Problem**: Logic mixed with DOM manipulation and state mutation makes systems fragile.
**Solution**: 
1. Define **Data Specifications** (e.g., Zod schemas) for all core entities.
2. Implement **Pure Transformers** that take facts and produce signals/UI-ready data.
3. Keep the **Shell** (main entry point) responsible only for side effects (I/O, DOM).

## Headless CMS Curation (The Edge Signal Proxy)
**Problem**: Public automated data feeds (RSS) contain extreme noise-to-signal ratios, and basic local proxies fail on static global deployments.
**Solution**: 
1. Establish a remote "Fact" store (e.g. Jira Boards).
2. Fetch validated tickets via **Cloudflare Edge Functions** (`functions/api/...`), hiding secrets entirely inside Wrangler environment variables instead of exposing node buffers.
3. Apply `Zod` coercion immediately on the client upon receipt to guarantee "Data as Reality" compliance.

## Weighted Signal Computation
**Pattern**: Use weighted averages that factor in source reliability and recency.
**Implementation**:
```typescript
const recencyWeight = event.origin === "live" ? Math.max(0.58, 1 - index * 0.08) : 0.95;
const combinedWeight = recencyWeight * sourceWeight;
total += score * combinedWeight;
```

## Situation Room Aesthetic
**Aesthetic**: Editorial, urgent, newspaper-inspired.
**Tokens**:
- Typography: Serif for display (Playfair), Sans for logic (Inter), Mono for data (JetBrains).
- Colors: OKLCH for high-fidelity signals.
- Layout: High-density, multi-panel dashboard.

## Stateless Pure Projections (The Rich Hickey UI Path)
**Problem**: Missing or broken UI elements occur when imperative innerHTML assignments are buried deep in asynchronous and domain-logic functions (e.g., dropping `driverList`).
**Solution**:
1. Treat all UI templates as "Pure String Projections": `Data -> String`.
2. Extract template logic into independent view layers (e.g., `src/view/templates.ts`).
3. Only the outermost "shell" module (`main.ts`) binds events and pipes `state` into the DOM.
**Example**:
```typescript
export function renderDrivers(drivers: Driver[]): string {
  return drivers.map(d => `<article class="driver-item">...</article>`).join("");
}
elements.driverList.innerHTML = renderDrivers(signal.drivers);
```
