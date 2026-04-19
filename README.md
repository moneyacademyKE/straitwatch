# StraitWatch

`StraitWatch` is a lightweight TypeScript browser app for monitoring Iran-related conflict developments and translating them into a directional oil-price signal.

## What it does

- Shows a directional call for oil: up, down, or neutral
- Scores escalation, supply disruption, and diplomacy
- Pulls live headlines from Google News RSS through a local Vite proxy
- Pulls live Binance oil pricing for `CLUSDT` crude oil and `BZUSDT` Brent crude
- Pulls live Polymarket odds for active Iran, Hormuz, and oil tanker markets
- Sends analysis to Gemini through a server-side route using `v1beta/models/gemini-3.1-flash-lite-preview`
- Lets an analyst add new catalysts manually
- Explains the signal in plain language instead of just showing a number

## How to run

1. Run `bun install`
2. Put your Gemini key in `.env` as `GEMINI_API_KEY=...`
3. Run `bun run dev`
4. Open the local Vite URL printed in the terminal

For a production build, run `bun run build`.

## Notes

- The current version is a front-end prototype with a built-in scoring engine, a live RSS-backed news layer, and a server-side Gemini analysis route.
- The live feed uses Google News RSS search results for Iran, Hormuz, crude, shipping, tanker, and sanctions coverage.
- Binance pricing comes from the public `fapi.binance.com` futures feed, using the commodity perpetual contracts `CLUSDT` and `BZUSDT`.
- Polymarket odds come from the public Gamma search API and are shown as implied probabilities for active markets.
- The Gemini endpoint is kept server-side so the API key is not exposed in the browser bundle.
- It does **not** make real financial predictions and should be treated as an analysis aid, not trading advice.
- The `AI analysis prompt` field feeds the Gemini request directly.

## Architecture Certification (Rich Hickey \"Simple Made Easy\")

This frontend has been strictly certified under Rich Hickey's "Simple Made Easy" principles:
1. **Uncoupled Pure Data Projections:** UI rendering has been removed from application state control flow. `src/view/templates.ts` converts standard domain facts into strictly controlled HTML strings without asynchronous execution or side-effects.
2. **Immutable Data Shapes:** Utilizing `Zod` domain specifications (`src/domain/specs.ts`) to verify JSON from third parties edge APIs, effectively avoiding null references and malformed DOM injection.
3. **Red/Green Verified Design Fidelity:** The design system implements the `straitwatch` high-fidelity editorial themes via strict class implementations, completely detached from inline scripts. TDD rigorously checks strings to verify HTML component boundaries are strictly adhered to.
