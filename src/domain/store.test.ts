import { describe, it, expect } from "vitest";
import { reduce, AppState, AppAction, getInitialState } from "./store";
import { MarketEvent } from "./specs";

describe("Rich Hickey State Reducer", () => {
  it("returns initial state", () => {
    const state = getInitialState();
    expect(state.liveStatus).toBe("idle");
    expect(state.liveEvents).toEqual([]);
  });

  it("handles LIVE_NEWS_FETCH_START pure transition", () => {
    const init = getInitialState();
    const next = reduce(init, { type: "LIVE_NEWS_FETCH_START" });
    expect(next.liveStatus).toBe("loading");
    expect(next).not.toBe(init); // strictly immutable
  });

  it("handles LIVE_NEWS_FETCH_SUCCESS", () => {
    const init = getInitialState();
    const mockEvents = [{ id: "test", tone: "neutral", priceBias: 0 }] as MarketEvent[];
    const now = new Date();
    const next = reduce(init, { type: "LIVE_NEWS_FETCH_SUCCESS", payload: { events: mockEvents, timestamp: now } });
    
    expect(next.liveStatus).toBe("ready");
    expect(next.liveEvents).toBe(mockEvents);
    expect(next.lastFetchedAt).toBe(now);
  });

  it("handles MANUAL_EVENT_ADDED", () => {
    const init = getInitialState();
    const mockEvent = { id: "manual" } as MarketEvent;
    const next = reduce(init, { type: "MANUAL_EVENT_ADDED", payload: mockEvent });
    
    expect(next.manualEvents.length).toBe(1);
    expect(next.manualEvents[0]).toBe(mockEvent);
  });
});
