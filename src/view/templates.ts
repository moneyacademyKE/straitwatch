import { MarketEvent, Driver } from "../domain/specs";

// --- Formatting Utilities ---
export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

export function formatChangePercent(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function formatProbability(value: number | null): string {
  if (value === null) return "n/a";
  return `${(value * 100).toFixed(1)}%`;
}

export function formatRelativeTime(date: Date | string): string {
  const now = new Date();
  const then = new Date(date);
  const diff = Math.floor((now.getTime() - then.getTime()) / 60000);

  if (diff < 1) return "just now";
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  return then.toLocaleDateString();
}

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function escapeAttribute(value: string): string {
  return escapeHtml(value);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// --- HTML Projections ---

export function renderDrivers(drivers: Driver[]): string {
  if (!drivers || drivers.length === 0) return "";
  
  return drivers.map(d => `
    <article class="driver-item">
      <span class="feed-item__badge" data-tone="${d.tone}">${escapeHtml(d.label)}</span>
      <p class="panel-note" style="margin:0">${escapeHtml(d.detail)}</p>
      <span class="driver-item__impact" data-tone="${d.tone}">${escapeHtml(d.impact)}</span>
    </article>
  `).join("");
}

export function renderFeed(events: MarketEvent[], allFacts: any[] = []): string {
  if (!events || events.length === 0) {
    return `<article class="feed-item feed-item--empty"><p class="feed-item__summary">No events loaded.</p></article>`;
  }

  return events.map(e => {
    // Cross-reference facts for this specific article
    const articleFacts = allFacts.filter(f => f.entity === e.id);

    return `
    <details class="feed-item feed-item--${e.origin}" data-tone="${e.tone}">
      <summary class="feed-item__summary-interactive" style="cursor: pointer; list-style: none;">
        <div class="feed-item__meta">
          <span>${escapeHtml(e.source)}</span>
          <span>${formatRelativeTime(e.timestamp)}</span>
        </div>
        <div class="feed-item__top">
          <h3 class="feed-item__headline" style="margin: 0; pointer-events: none;">${escapeHtml(e.headline)}</h3>
          <span class="feed-item__badge" data-tone="${e.tone}">${e.origin === "live" ? "Live" : "Analyst Note"}</span>
        </div>
      </summary>
      
      <div class="feed-item__content" style="margin-top: 1rem; border-top: 1px solid var(--border); padding-top: 1rem;">
        <p class="feed-item__summary" style="line-height: 1.6;">${escapeHtml(e.summary)}</p>
        
        ${articleFacts.length > 0 ? `
        <div class="article-evidence">
          ${articleFacts.map(f => `<span class="article-evidence__tag">#${escapeHtml(f.attribute.replace(':sw/', ''))}: ${escapeHtml(f.value)}</span>`).join('')}
        </div>
        ` : ''}

        <div class="feed-item__footer" style="margin-top: 1rem;">
          <span>Severity ${e.severity} &middot; Supply ${e.supply} &middot; Diplomacy ${e.diplomacy}</span>
        </div>
      </div>
    </details>
  `;}).join("");
}

export function renderFactsSummary(facts: any[]): string {
  if (!facts || facts.length === 0) {
    return `<p class="tg-empty">The Evidence Bureau is currently empty. Synchronizing edge fact base...</p>`;
  }

  // Deduplicate and group by entity
  const grouped = facts.reduce((acc, f) => {
    if (!acc[f.entity]) acc[f.entity] = [];
    acc[f.entity].push(f);
    return acc;
  }, {} as Record<string, any[]>);

  const entries = Object.entries(grouped).slice(0, 15);

  return `
    <table class="fact-table">
      <thead>
        <tr>
          <th>Entity / Assertion</th>
          <th>Attributes</th>
          <th>Tx</th>
        </tr>
      </thead>
      <tbody>
        ${entries.map(([eid, fList]) => {
          const headline = fList.find(f => f.attribute === ":sw/headline")?.value || eid;
          const actor = fList.find(f => f.attribute === ":sw/actor")?.value;
          const action = fList.find(f => f.attribute === ":sw/action")?.value;
          const signal = fList.find(f => f.attribute === ":sw/signal")?.value;
          const txId = fList[0]?.tx;

          return `
            <tr>
              <td>
                <div style="font-weight:700; color:#fff; font-family:var(--font-main); margin-bottom:4px;">${escapeHtml(headline)}</div>
                <div style="opacity:0.5; font-size:10px;">ID: ${escapeHtml(eid)}</div>
              </td>
              <td>
                ${actor ? `<span class="fact-badge fact-badge--actor">${escapeHtml(actor)}</span>` : ''}
                ${action ? `<span class="fact-badge fact-badge--action">${escapeHtml(action)}</span>` : ''}
                <span class="fact-sentiment fact-sentiment--${signal || 'neutral'}">${escapeHtml(signal || 'neutral')}</span>
              </td>
              <td style="opacity:0.6; font-size:10px;">${txId}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

export function renderBinanceMarkets(markets: any[]): string {
  if (!markets || markets.length === 0) return "";

  return markets.map(m => `
    <article class="market-card" data-tone="${m.priceChangePercent >= 0 ? 'bull' : 'bear'}">
      <div class="market-card__top">
        <div class="market-card__body">
          <div class="market-card__eyebrow">Binance &middot; ${escapeHtml(m.symbol)}</div>
          <h3 class="market-card__title">${escapeHtml(m.label || m.symbol)}</h3>
        </div>
        <div class="market-card__value">
          <strong>${formatUsd(m.lastPrice)}</strong>
          <span>${formatChangePercent(m.priceChangePercent)} 24h</span>
        </div>
      </div>
    </article>
  `).join("");
}

export function renderPolymarketMarkets(markets: any[]): string {
  if (!markets || markets.length === 0) return "";

  return markets.map(m => `
    <article class="market-card" data-tone="neutral">
      <div class="market-card__top">
        <div class="market-card__body">
          <h3 class="market-card__title">${escapeHtml(m.question)}</h3>
        </div>
        <div class="market-card__value">
          <strong>${formatProbability(m.primaryProbability)}</strong>
          <span>${escapeHtml(m.primaryOutcome || 'Yes')}</span>
          ${m.oneDayChange != null ? `<span style="font-size:0.75rem; color: ${m.oneDayChange >= 0 ? 'var(--bull, #4ade80)' : 'var(--bear, #f87171)'};">${m.oneDayChange >= 0 ? '▲' : '▼'} ${Math.abs(m.oneDayChange * 100).toFixed(1)}% 24h</span>` : ''}
        </div>
      </div>
    </article>
  `).join("");
}

export function renderMaritimeIncidents(incidents: any[]): string {
  if (!incidents || incidents.length === 0) {
    return `<article class="feed-item feed-item--empty"><p class="feed-item__summary">No maritime incidents detected.</p></article>`;
  }
  return incidents.map(inc => `
    <details class="feed-item feed-item--live" data-tone="bear">
      <summary class="feed-item__summary-interactive" style="cursor:pointer;list-style:none;">
        <div class="feed-item__meta">
          <span>⚓ ${escapeHtml(inc.source)}</span>
          <span>${formatRelativeTime(inc.publishedAt)}</span>
        </div>
        <div class="feed-item__top">
          <h3 class="feed-item__headline" style="margin:0;pointer-events:none;">${escapeHtml(inc.title)}</h3>
          <span class="feed-item__badge" data-tone="bear">Maritime</span>
        </div>
      </summary>
      <div class="feed-item__content" style="margin-top:1rem;border-top:1px solid var(--border);padding-top:1rem;">
        <p class="feed-item__summary" style="line-height:1.6;">${escapeHtml(inc.summary)}</p>
        ${inc.link ? `<div class="feed-item__footer" style="margin-top:0.75rem;">
          <a class="feed-item__link" href="${escapeAttribute(inc.link)}" target="_blank" rel="noreferrer">Read full report →</a>
        </div>` : ''}
      </div>
    </details>
  `).join("");
}

// --- Telegram Channel Posts Grid ---
// Renders a 2-row × auto-fill column grid of Telegram post cards.
export function renderTelegramPosts(posts: any[]): string {
  if (!posts || posts.length === 0) {
    return `<p class="tg-empty">No relevant channel posts yet — the bot is monitoring for oil, Iran, Hormuz, and energy signals.</p>`;
  }

  return `<div class="tg-grid">${posts.map(p => {
    const preview = p.text.length > 280 ? p.text.slice(0, 277) + "…" : p.text;
    // Tone heuristic: edited posts are notable; urgency keywords → bull/bear
    const hasBullish = /attack|seiz|block|missile|strike|escalat/i.test(p.text);
    const hasBearish = /ceasefire|deal|easing|de-escalat|calm/i.test(p.text);
    const tone = hasBullish ? "bull" : hasBearish ? "bear" : "neutral";

    return `
      <article class="tg-card" data-tone="${tone}">
        <div class="tg-card__header">
          <span class="tg-card__channel">📡 ${escapeHtml(p.chatUsername || p.chatTitle)}</span>
          <div class="tg-card__meta">
            ${p.isEdited ? `<span class="tg-card__edited">edited</span>` : ""}
            <span class="tg-card__time">${formatRelativeTime(p.date)}</span>
          </div>
        </div>
        <p class="tg-card__text">${escapeHtml(preview)}</p>
        ${p.link ? `<a class="tg-card__link" href="${escapeAttribute(p.link)}" target="_blank" rel="noreferrer">Open in Telegram →</a>` : ""}
      </article>
    `;
  }).join("")}</div>`;
}

