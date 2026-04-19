export interface Env {
  GEMINI_API_KEY: string;
  JIRA_API_TOKEN: string;
  JIRA_DOMAIN: string;
  ASSETS: { fetch: (req: Request) => Promise<Response> };
}

// ==== Shared Utilities ====
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseOptionalNumber(value: unknown): number | null {
  const numericValue = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(numericValue) ? numericValue : null;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

// ==== Endpoints ====

// ==== Multi-Feed RSS Aggregator ====

// Direct publisher RSS feeds that return real article URLs (not Google News SPA redirects).
const RSS_FEEDS = [
  // Google News aggregated queries (description-only, no scraping)
  { url: "https://news.google.com/rss/search?q=%22crude+oil%22+Iran+OR+%22Middle+East%22&hl=en-US&gl=US&ceid=US:en", source: "Google News", direct: false },
  { url: "https://news.google.com/rss/search?q=%22strait+of+hormuz%22+OR+%22oil+prices%22&hl=en-US&gl=US&ceid=US:en", source: "Google News · Hormuz", direct: false },
  // Energy-specific
  { url: "https://oilprice.com/rss/main", source: "OilPrice.com", direct: true },
  { url: "https://www.rigzone.com/news/rss/rigzone_latest.aspx", source: "Rigzone", direct: true },
  { url: "https://www.eia.gov/rss/todayinenergy.xml", source: "EIA", direct: true },
  { url: "https://www.cnbc.com/id/19836768/device/rss/rss.html", source: "CNBC Energy", direct: true },
  // Global publishers
  { url: "https://feeds.bbci.co.uk/news/business/rss.xml", source: "BBC Business", direct: true },
  { url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml", source: "BBC · Middle East", direct: true },
  { url: "https://www.aljazeera.com/xml/rss/all.xml", source: "Al Jazeera", direct: true },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml", source: "NY Times", direct: true },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/Energy.xml", source: "NYT Energy", direct: true },
  { url: "https://feeds.skynews.com/feeds/rss/world.xml", source: "Sky News", direct: true },
  { url: "https://www.theguardian.com/world/rss", source: "The Guardian", direct: true },
  { url: "https://feeds.washingtonpost.com/rss/world", source: "Washington Post", direct: true },
  { url: "https://feeds.reuters.com/reuters/topNews", source: "Reuters", direct: true },
  // Middle East & Regional
  { url: "https://www.middleeasteye.net/rss", source: "Middle East Eye", direct: true },
  { url: "https://www.arabnews.com/rss.xml", source: "Arab News", direct: true },
  { url: "https://www.thenationalnews.com/rss", source: "The National UAE", direct: true },
  { url: "https://www.timesofisrael.com/feed/", source: "Times of Israel", direct: true },
  { url: "https://www.jpost.com/rss", source: "Jerusalem Post", direct: true },
];

// Keywords to filter relevant articles from general feeds
const RELEVANCE_KEYWORDS = /oil|crude|iran|hormuz|opec|tanker|sanctions|petroleum|energy|barrel|brent|wti|strait|gulf|middle east|irgc|shipper|maritime|chokepoint|blockade/i;

class FullTextExtractor {
  text = "";
  textChunk(chunk: { text: string }) {
    this.text += chunk.text + " ";
  }
}

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

async function scrapeArticle(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StraitWatch/1.0)" },
    });
    if (!res.ok) return "";
    const HTMLRewriterClass = (globalThis as any).HTMLRewriter;
    const extractor = new FullTextExtractor();
    const rewriter = new HTMLRewriterClass().on("p", {
      text(chunk: { text: string }) { extractor.textChunk(chunk); }
    });
    await rewriter.transform(res).text();
    return extractor.text.replace(/\s+/g, " ").trim();
  } catch {
    return "";
  }
}

async function handleNewsFullText(): Promise<Response> {
  const allEvents: any[] = [];

  const feedResults = await Promise.allSettled(RSS_FEEDS.map(async (feed) => {
    const res = await fetch(feed.url);
    if (!res.ok) return [];
    const xml = await res.text();

    // Take 6 per feed — keeps total subrequest count well below Cloudflare's 50-limit ceiling
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 6);
    const parsed = items.map((match, index) => {
      const payload = match[1];
      const title = payload.match(/<title>([\s\S]*?)<\/title>/)?.[1]
        ?.replace("<![CDATA[", "")?.replace("]]>", "")?.trim() || "";
      const link = payload.match(/<link[^>]*>([\s\S]*?)<\/link>/)?.[1]?.trim()
        || payload.match(/<link[^>]*\/>/)?.[0]?.match(/href="([^"]+)"/)?.[1] || "";
      const pubDate = payload.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || new Date().toISOString();
      const description = payload.match(/<description>([\s\S]*?)<\/description>/)?.[1]
        ?.replace("<![CDATA[", "")?.replace("]]>", "") || "";
      const sourceName = payload.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] || feed.source;

      return { title, link, pubDate, description, sourceName, isDirect: feed.direct };
    });

    // Filter for relevance on general feeds
    return parsed.filter(p => p.title && RELEVANCE_KEYWORDS.test(p.title + " " + p.description));
  }));

  // Flatten all feed results
  const candidates = feedResults
    .filter((r): r is PromiseFulfilledResult<any[]> => r.status === "fulfilled")
    .flatMap(r => r.value);

  // Deduplicate by title similarity, sort newest first, take best 12
  const seen = new Set<string>();
  const sorted = candidates
    .filter(c => { const k = c.title.toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime())
    .slice(0, 12);

  // For direct-link feeds, attempt HTMLRewriter scraping on real article URLs.
  // For Google News feeds, use the RSS description directly (their links are JS-only SPA redirects).
  const enriched = await Promise.allSettled(sorted.map(async (item, index) => {
    let fullText = "";

    if (item.isDirect && item.link) {
      fullText = await scrapeArticle(item.link);
    }

    // Fallback: use RSS description (strip HTML tags)
    if (!fullText) {
      fullText = stripHtmlTags(item.description);
    }

    return {
      id: `news-${index}-${Date.now()}`,
      headline: stripHtmlTags(item.title),
      // rawText is the full scraped body (or description fallback) for the client-side scorer.
      // The client scoreArticle() function uses this to compute accurate severity/supply/diplomacy.
      rawText: fullText || stripHtmlTags(item.description),
      source: stripHtmlTags(item.sourceName),
      publishedAt: item.pubDate,
      url: item.link,
    };
  }));

  const events = enriched
    .map(r => r.status === "fulfilled" ? r.value : null)
    .filter(Boolean);

  return new Response(JSON.stringify(events), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

async function handleGeminiAnalyze(request: Request, env: Env): Promise<Response> {
  if (!env.GEMINI_API_KEY) return new Response(JSON.stringify({ error: "Missing KEY" }), { status: 500 });

  const body = await request.json() as any;
  const prompt = typeof body.prompt === "string" && body.prompt.trim().length > 0 ? body.prompt.trim() : "Analyze this Iran-related event for crude oil direction.";
  const signal = body.signal ?? {};
  const events = Array.isArray(body.events) ? body.events.slice(0, 6) : [];
  const binanceMarkets: any[] = Array.isArray(body.binanceMarkets) ? body.binanceMarkets : [];
  const polymarketMarkets: any[] = Array.isArray(body.polymarketMarkets) ? body.polymarketMarkets : [];

  // Build Binance context string
  const binanceContext = binanceMarkets.length > 0
    ? "Crude futures 24h: " + binanceMarkets
        .map((m: any) => `${m.label ?? m.symbol}: ${m.lastPrice != null ? `$${Number(m.lastPrice).toFixed(2)}` : "N/A"} (${m.priceChangePercent != null ? (Number(m.priceChangePercent) >= 0 ? "+" : "") + Number(m.priceChangePercent).toFixed(2) + "% 24h" : "change N/A"})`)
        .join("; ")
    : "Crude futures: no live data.";

  // Build Polymarket context string
  const polyContext = polymarketMarkets.length > 0
    ? "Prediction markets: " + polymarketMarkets
        .slice(0, 3)
        .map((m: any) => `"${m.question}" → ${Math.round((m.primaryProbability ?? 0.5) * 100)}% probability`)
        .join("; ")
    : "Prediction markets: no live data.";

  const contents = [
    "You are an energy-market analyst focused on Iran-related conflict and crude oil pricing.",
    "Return only JSON that matches the schema.",
    `User instruction: ${prompt}`,
    `Current local signal: direction=${signal.direction ?? "flat"}, confidence=${signal.confidence ?? 0}, pressure=${signal.pressure ?? 0}, escalation=${signal.escalation ?? 0}, supply=${signal.supply ?? 0}, diplomacy=${signal.diplomacy ?? 0}.`,
    binanceContext,
    polyContext,
    "Recent headlines:",
    ...events.map(
      (event: any, index: number) =>
        `#${index + 1} ${event.headline ?? "(missing headline)"} | severity ${event.severity ?? 0} | supply ${event.supply ?? 0} | diplomacy ${event.diplomacy ?? 0}`
    ),
    "Use the live futures prices and prediction market probabilities as hard market evidence. Assess whether oil is likely to move up, down, or stay flat. Focus on supply disruption, shipping lanes, sanctions, retaliation risk, and de-escalation. Do not mention trading advice."
  ].join("\n");

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-preview:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: contents }] }],
      generationConfig: {
        temperature: 0.2, response_mime_type: "application/json",
        response_schema: {
          type: "OBJECT",
          properties: {
            direction: { type: "STRING" }, verdict: { type: "STRING" }, confidence: { type: "INTEGER" },
            summary: { type: "STRING" }, reasons: { type: "ARRAY", items: { type: "STRING" } },
            watchItems: { type: "ARRAY", items: { type: "STRING" } }, caveat: { type: "STRING" }
          },
          required: ["direction", "verdict", "confidence", "summary", "reasons", "watchItems", "caveat"]
        }
      }
    })
  });

  if (!response.ok) return new Response(JSON.stringify({ error: await response.text() }), { status: response.status });
  const payload = await response.json() as any;
  const text = payload.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("").trim() ?? "";
  if (!text) return new Response(JSON.stringify({ error: "Gemini empty" }), { status: 502 });

  const parsed = JSON.parse(text);
  const direction = parsed.direction === "up" || parsed.direction === "down" ? parsed.direction : "flat";

  return new Response(JSON.stringify({
    direction, verdict: parsed.verdict ?? "Unavailable", confidence: clamp(Number(parsed.confidence ?? 0), 0, 100),
    summary: parsed.summary ?? "", reasons: toStringArray(parsed.reasons), watchItems: toStringArray(parsed.watchItems), caveat: parsed.caveat ?? "", model: "gemini"
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

async function handleBinanceOil(): Promise<Response> {
  const BINANCE_OIL_CONTRACTS = [{ symbol: "CLUSDT", label: "Crude oil", type: "TradFi perpetual" }, { symbol: "BZUSDT", label: "Brent crude", type: "TradFi perpetual" }];
  const fetchedAt = new Date().toISOString();
  const warnings: string[] = [];

  const results = await Promise.allSettled(
    BINANCE_OIL_CONTRACTS.map(async (c) => {
      const response = await fetch(`https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=${c.symbol}`, { cf: { cacheEverything: false } } as unknown as RequestInit);
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const data = await response.json() as any;
      
      const lastPrice = parseOptionalNumber(data.lastPrice);
      if (lastPrice === null) throw new Error("Incomplete");

      return {
        symbol: c.symbol, label: c.label, contractType: c.type, lastPrice,
        priceChange: parseOptionalNumber(data.priceChange), priceChangePercent: parseOptionalNumber(data.priceChangePercent),
        openPrice: parseOptionalNumber(data.openPrice), highPrice: parseOptionalNumber(data.highPrice),
        lowPrice: parseOptionalNumber(data.lowPrice), quoteVolume: parseOptionalNumber(data.quoteVolume),
        updatedAt: fetchedAt
      };
    })
  );

  const markets = results.reduce<any[]>((acc, res) => {
    if (res.status === "fulfilled") acc.push(res.value);
    else warnings.push(res.reason instanceof Error ? res.reason.message : "Binance API failed");
    return acc;
  }, []);

  return new Response(JSON.stringify({ fetchedAt, markets, warnings }), { status: 200, headers: { "Content-Type": "application/json" } });
}

async function handlePolymarketMarkets(): Promise<Response> {
  const TARGETS = ["Strait of Hormuz", "Iran", "oil tanker"];
  const marketsByCondition = new Map<string, any>();
  const warnings: string[] = [];
  const fetchedAt = new Date().toISOString();

  const results = await Promise.allSettled(TARGETS.map(async (q) => {
    const res = await fetch(`https://gamma-api.polymarket.com/public-search?q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error("Search failed");
    const data = await res.json() as any;
    for (const evt of data.events ?? []) {
      for (const mkt of evt.markets ?? []) {
        if (!mkt.question || !mkt.conditionId || mkt.active === false || mkt.closed) continue;
        
        // outcomePrices comes back as a JSON-encoded string e.g. "[\"0.225\", \"0.775\"]"
        let rawPrices: any = mkt.outcomePrices;
        if (typeof rawPrices === "string") {
          try { rawPrices = JSON.parse(rawPrices); } catch { rawPrices = null; }
        }
        const prices = Array.isArray(rawPrices) ? rawPrices.map(Number) : null;
        
        // Use lastTradePrice directly if available (most accurate), else fall back to outcomePrices[0]
        const yesProbability = typeof mkt.lastTradePrice === "number"
          ? mkt.lastTradePrice
          : prices?.[0] ?? 0.5;

        // Derive outcome labels
        let rawOutcomes: any = mkt.outcomes;
        if (typeof rawOutcomes === "string") {
          try { rawOutcomes = JSON.parse(rawOutcomes); } catch { rawOutcomes = null; }
        }
        const yesLabel = Array.isArray(rawOutcomes) ? rawOutcomes[0] : "Yes";

        marketsByCondition.set(mkt.conditionId, {
          question: mkt.question, conditionId: mkt.conditionId,
          primaryOutcome: yesLabel,
          primaryProbability: clamp(yesProbability, 0, 1),
          oneDayChange: mkt.oneDayPriceChange ?? null,
          liquidity: parseOptionalNumber(mkt.liquidityNum) ?? 0,
          volume24hr: parseOptionalNumber(mkt.volume24hr) ?? 0
        });
      }
    }
  }));

  results.forEach(r => { if (r.status === "rejected") warnings.push("Polymarket degraded"); });
  const markets = Array.from(marketsByCondition.values()).sort((a, b) => b.liquidity - a.liquidity).slice(0, 4);
  return new Response(JSON.stringify({ fetchedAt, markets, warnings }), { status: 200, headers: { "Content-Type": "application/json" } });
}

// ==== Maritime Data: Strait of Hormuz ====

const MARITIME_FEEDS = [
  { url: "https://gcaptain.com/tag/hormuz/feed/",       source: "gCaptain · Hormuz",  direct: true },
  { url: "https://gcaptain.com/tag/iran-tanker/feed/",  source: "gCaptain · Tankers", direct: true },
  { url: "https://gcaptain.com/tag/irgc/feed/",         source: "gCaptain · IRGC",    direct: true },
  { url: "https://gcaptain.com/feed/",                  source: "gCaptain",            direct: true },
];

const MARITIME_KEYWORDS = /hormuz|strait|tanker|irgc|iran.*ship|ship.*iran|persian gulf|naval|seizure|seized|blockade|passage|transit|vessel.*fire|fired.*vessel/i;

async function handleMaritimeHormuz(): Promise<Response> {
  const fetchedAt = new Date().toISOString();

  const feedResults = await Promise.allSettled(MARITIME_FEEDS.map(async (feed) => {
    const res = await fetch(feed.url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StraitWatch/1.0)" }
    });
    if (!res.ok) return [];
    const xml = await res.text();

    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 15);
    return items.map(match => {
      const p = match[1];
      const title       = stripHtmlTags(p.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.replace("<![CDATA[", "")?.replace("]]>", "") ?? "");
      const link        = p.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() ?? "";
      const pubDate     = p.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? fetchedAt;
      const description = stripHtmlTags(
        (p.match(/<description>([\s\S]*?)<\/description>/)?.[1] ?? "")
          .replace("<![CDATA[", "").replace("]]>", "")
      );
      return { title, link, pubDate, description, source: feed.source, isDirect: feed.direct };
    }).filter(i => i.title && MARITIME_KEYWORDS.test(i.title + " " + i.description));
  }));

  // Deduplicate by title, sort newest first, take top 6
  const seen = new Set<string>();
  const candidates = feedResults
    .filter((r): r is PromiseFulfilledResult<any[]> => r.status === "fulfilled")
    .flatMap(r => r.value)
    .filter(i => { if (seen.has(i.title)) return false; seen.add(i.title); return true; })
    .sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime())
    .slice(0, 6);

  // Attempt full-text scrape on direct WordPress links (gCaptain uses real URLs)
  const incidents = await Promise.allSettled(candidates.map(async (item, idx) => {
    let fullText = "";
    if (item.isDirect && item.link) {
      fullText = await scrapeArticle(item.link);
    }
    return {
      id:          `maritime-${idx}-${Date.now()}`,
      title:       item.title,
      summary:     fullText || item.description || item.title,
      source:      item.source,
      link:        item.link,
      publishedAt: item.pubDate,
    };
  }));

  const data = incidents
    .map(r => r.status === "fulfilled" ? r.value : null)
    .filter(Boolean);

  return new Response(JSON.stringify({ fetchedAt, incidents: data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

// ==== Main Worker Interface ====

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (request.method === "GET" && url.pathname === "/api/news/fulltext") {
        return await handleNewsFullText();
      }
      if (request.method === "POST" && url.pathname === "/api/gemini/analyze") {
        return await handleGeminiAnalyze(request, env);
      }
      if (request.method === "GET" && url.pathname === "/api/binance/oil") {
        return await handleBinanceOil();
      }
      if (request.method === "GET" && url.pathname === "/api/polymarket/markets") {
        return await handlePolymarketMarkets();
      }
      if (request.method === "GET" && url.pathname === "/api/maritime/hormuz") {
        return await handleMaritimeHormuz();
      }

      // If it doesn't match our API, forward natively to the Cloudflare Pages/Assets bucket
      return env.ASSETS.fetch(request);
      
    } catch (err) {
      return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Internal Edge Error" }), { status: 500 });
    }
  }
};
