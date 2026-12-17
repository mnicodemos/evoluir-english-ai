import { describe, expect, it } from "vitest";

import {
  isTtsDailyQuotaError,
  TTS_DAILY_REQUEST_BUDGET,
  TTS_INFLIGHT_WAIT_MS,
  TTS_SPECULATIVE_DAILY_CAP,
  ttsQuotaDayKey,
  ttsQuotaRetryAfterSeconds,
  ttsSpeculativeAllowed,
} from "@/lib/ttsQuota";

describe("isTtsDailyQuotaError", () => {
  it("recognises the provider's daily-quota wording", () => {
    expect(isTtsDailyQuotaError("limit: 100 requests per day on Tier 1")).toBe(true);
    expect(isTtsDailyQuotaError("Quota exceeded: daily limit")).toBe(true);
  });

  it("does not mistake a per-minute limit for a daily one", () => {
    expect(isTtsDailyQuotaError("limit: 10 requests per minute")).toBe(false);
    expect(isTtsDailyQuotaError("")).toBe(false);
  });
});

describe("ttsQuotaRetryAfterSeconds", () => {
  it("rounds up and never goes below one second", () => {
    expect(ttsQuotaRetryAfterSeconds(10_500, 0)).toBe(11);
    expect(ttsQuotaRetryAfterSeconds(0, 5_000)).toBe(1);
  });
});

describe("TTS_INFLIGHT_WAIT_MS", () => {
  it("waits long enough for a short line to land in cache, never minutes", () => {
    expect(TTS_INFLIGHT_WAIT_MS).toBeGreaterThanOrEqual(5_000);
    expect(TTS_INFLIGHT_WAIT_MS).toBeLessThanOrEqual(10_000);
  });
});

describe("speculative preparation budget", () => {
  it("keeps part of the daily budget for tapped audio", () => {
    expect(TTS_SPECULATIVE_DAILY_CAP).toBeLessThan(TTS_DAILY_REQUEST_BUDGET);
    expect(ttsSpeculativeAllowed(0)).toBe(true);
    expect(ttsSpeculativeAllowed(TTS_SPECULATIVE_DAILY_CAP - 1)).toBe(true);
    expect(ttsSpeculativeAllowed(TTS_SPECULATIVE_DAILY_CAP)).toBe(false);
    expect(ttsSpeculativeAllowed(TTS_DAILY_REQUEST_BUDGET)).toBe(false);
  });

  it("keys the budget by the provider's Pacific day", () => {
    // 2026-12-18 02:00 UTC is still 2026-12-17 in Los Angeles.
    expect(ttsQuotaDayKey(Date.UTC(2026, 11, 18, 2))).toBe("2026-12-17");
    expect(ttsQuotaDayKey(Date.UTC(2026, 11, 18, 12))).toBe("2026-12-18");
  });
});
