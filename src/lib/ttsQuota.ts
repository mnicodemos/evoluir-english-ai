// The TTS models' Tier 1 quota is per day (100 requests/day, Admin audit
// 2026-12-17: 31% of voice calls failed in 24 h). A daily-quota refusal does
// not pass in seconds, so it is told apart from a per-minute limit: the
// browser stops retrying it at once and the server remembers the exhausted
// model for a while instead of asking it again for every student.

export const TTS_DAILY_LIMIT_CODE = "tts_daily_limit";

/** How long an exhausted TTS model is skipped before it is asked again. */
export const TTS_DAILY_QUOTA_CIRCUIT_MS = 15 * 60_000;

/** True when the provider's refusal names a daily (not per-minute) quota. */
export function isTtsDailyQuotaError(detail: string): boolean {
  return /per\s*day|daily|requests?\s*per\s*day|RPD/i.test(detail);
}

/** Seconds to tell the client to wait, from the circuit's remaining time. */
export function ttsQuotaRetryAfterSeconds(untilMs: number, nowMs: number): number {
  return Math.max(1, Math.ceil((untilMs - nowMs) / 1000));
}
