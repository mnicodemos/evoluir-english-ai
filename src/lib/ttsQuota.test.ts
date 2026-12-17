import { describe, expect, it } from "vitest";

import {
  isTtsDailyQuotaError,
  TTS_INFLIGHT_WAIT_MS,
  ttsQuotaRetryAfterSeconds,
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
