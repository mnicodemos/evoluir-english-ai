// The TTS models' Tier 1 quota is per day (100 requests/day, Admin audit
// 2026-12-17: 31% of voice calls failed in 24 h). A daily-quota refusal does
// not pass in seconds, so it is told apart from a per-minute limit: the
// browser stops retrying it at once and the server remembers the exhausted
// model for a while instead of asking it again for every student.

export const TTS_DAILY_LIMIT_CODE = "tts_daily_limit";

/** How long an exhausted TTS model is skipped before it is asked again. */
export const TTS_DAILY_QUOTA_CIRCUIT_MS = 15 * 60_000;

/**
 * How long an identical fixed-audio request waits for the generation already
 * in flight to land in the shared cache before generating its own copy.
 * Long enough for a short line to be generated and stored, short enough
 * that the waiting screen still reaches its fallback in seconds.
 */
export const TTS_INFLIGHT_WAIT_MS = 8_000;

/** True when the provider's refusal names a daily (not per-minute) quota. */
export function isTtsDailyQuotaError(detail: string): boolean {
  return /per\s*day|daily|requests?\s*per\s*day|RPD/i.test(detail);
}

/** Seconds to tell the client to wait, from the circuit's remaining time. */
export function ttsQuotaRetryAfterSeconds(untilMs: number, nowMs: number): number {
  return Math.max(1, Math.ceil((untilMs - nowMs) / 1000));
}

/** Requests each TTS model may generate per day on Tier 1. */
export const TTS_DAILY_REQUEST_BUDGET = 100;

/**
 * Speculative preparation (the next line, prepared before any tap) stops
 * generating once this many requests were generated today, keeping the rest
 * of the daily budget for audio a student actually tapped. A refused
 * preparation answers like a cache miss; the tap generates it instead.
 */
export const TTS_SPECULATIVE_DAILY_CAP = 70;

/** Day the provider's daily quota belongs to (it resets at Pacific midnight). */
export function ttsQuotaDayKey(nowMs: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(nowMs);
}

/** True while speculative preparation may still spend today's budget. */
export function ttsSpeculativeAllowed(generatedToday: number): boolean {
  return generatedToday < TTS_SPECULATIVE_DAILY_CAP;
}
