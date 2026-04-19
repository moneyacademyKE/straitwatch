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

export function renderFeed(events: MarketEvent[]): string {
  if (!events || events.length === 0) {
    return `<article class="feed-item feed-item--empty"><p class="feed-item__summary">No events loaded.</p></article>`;
  }

  return events.map(e => `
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
        <div class="feed-item__footer" style="margin-top: 1rem;">
          <span>Severity ${e.severity} &middot; Supply ${e.supply} &middot; Diplomacy ${e.diplomacy}</span>
        </div>
      </div>
    </details>
  `).join("");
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
