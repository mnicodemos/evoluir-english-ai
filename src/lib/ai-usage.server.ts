import { ttsCacheHitCounterKey } from "./ttsCacheKey";

export const AI_OPERATIONS = [
  "chat",
  "talking",
  "tts",
  "transcription",
  "lesson_generation",
  "quiz_generation",
  "vocabulary_generation",
  "writing_correction",
  "dictionary",
  "teacher",
] as const;

export type AiOperation = (typeof AI_OPERATIONS)[number];

type UsageTicket = { eventId: string; startedAt: number };

export class AiUsageError extends Error {
  status: number;
  code: string;
  retryAfter: number;

  constructor(status: number, code: string, message: string, retryAfter = 0) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function hashAiRequest(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * A request can end without closing its own record (network drop, the student
 * leaving the page, an unexpected provider error). Those records used to keep
 * the "one request at a time" guard locked, so the next attempt was refused
 * with "another AI request is already running". Any record older than this is
 * treated as abandoned and closed on the next attempt — no timer, no polling.
 */
export const ABANDONED_USAGE_SECONDS = 90;

/**
 * AI Speaking is cut by the server after 20 s (aiChat) and its stream after
 * 20 s without a first chunk, so a "talking" record still open after 30 s is
 * abandoned. Releasing it sooner than the general 90 s stops one lost record
 * from blocking the student's next opener or reply (user report, 2026-10-17:
 * every talking record of 48 h stayed pending and the next calls were refused
 * with "Another AI request is already running").
 */
export const TALKING_ABANDONED_SECONDS = 30;

/**
 * Short operations whose own stale records are released after
 * TALKING_ABANDONED_SECONDS: AI Speaking and the voice (tts). A word's or a
 * sentence's audio streams in a few seconds, and a stream the browser drops
 * without closing it left the record open for 90 s (user report, 2026-10-23:
 * Vocabulary's speaker answered "Another AI request is already running").
 */
const QUICK_RELEASE_OPERATIONS: readonly string[] = ["talking", "tts"];

/** Seconds after which an open record of this operation counts as abandoned. */
export function abandonedAfterSeconds(operation: string): number {
  return QUICK_RELEASE_OPERATIONS.includes(operation)
    ? TALKING_ABANDONED_SECONDS
    : ABANDONED_USAGE_SECONDS;
}

export function isAbandonedUsage(createdAt: string, now = Date.now()): boolean {
  const started = Date.parse(createdAt);
  if (!Number.isFinite(started)) return false;
  return now - started >= ABANDONED_USAGE_SECONDS * 1000;
}

/**
 * Closes every abandoned record (any user, any operation) older than the
 * limit, so nothing stays "running" indefinitely in the usage queue.
 */
export async function releaseAbandonedAiUsage(userId: string, operation: AiOperation) {
  const db = await admin();
  const closed = {
    status: "error",
    success: false,
    error_code: "abandoned",
    error_message: "Request ended without completing",
    completed_at: new Date().toISOString(),
  };
  const cutoff = new Date(Date.now() - ABANDONED_USAGE_SECONDS * 1000).toISOString();
  const everyone = db
    .from("ai_usage_events")
    .update(closed)
    .eq("status", "pending")
    .lt("created_at", cutoff);
  // The student's own AI Speaking and voice records are released sooner (see above).
  const talkingCutoff = new Date(Date.now() - TALKING_ABANDONED_SECONDS * 1000).toISOString();
  const talking = QUICK_RELEASE_OPERATIONS.includes(operation)
    ? db
        .from("ai_usage_events")
        .update(closed)
        .eq("status", "pending")
        .eq("user_id", userId)
        .eq("operation", operation)
        .lt("created_at", talkingCutoff)
    : null;
  await Promise.all([everyone, talking]);
}

export type AiLimitRow = {
  daily_limit: number;
  monthly_limit: number;
  premium_daily_limit: number;
  premium_monthly_limit: number;
  min_interval_seconds: number;
  max_concurrent: number;
  enabled: boolean;
  cache_ttl_seconds: number;
  /** NULL = no global limit (default for every operation). */
  global_max_concurrent: number | null;
};

/** Single read of the operation's ai_limits row (limits + cache TTL). Null on failure. */
export async function loadAiLimit(operation: AiOperation): Promise<AiLimitRow | null> {
  const db = await admin();
  const { data, error } = await db
    .from("ai_limits")
    .select(
      "daily_limit, monthly_limit, premium_daily_limit, premium_monthly_limit, min_interval_seconds, max_concurrent, enabled, cache_ttl_seconds, global_max_concurrent",
    )
    .eq("operation", operation)
    .maybeSingle();
  return error || !data ? null : data;
}

export async function reserveAiUsage(input: {
  userId: string;
  operation: AiOperation;
  model: string;
  requestHash?: string;
  /** ai_limits row already loaded in this request; omitted = read it here. */
  limit?: AiLimitRow | null;
  /** The caller already closed abandoned records in parallel with its reads. */
  abandonedReleased?: boolean;
}): Promise<UsageTicket> {
  if (!input.abandonedReleased) await releaseAbandonedAiUsage(input.userId, input.operation);
  const db = await admin();

  // Reuse the row already read by the caller (same request) instead of reading ai_limits again.
  const limit = input.limit ?? (await loadAiLimit(input.operation));
  if (!limit)
    throw new AiUsageError(
      503,
      "limits_unavailable",
      "AI usage controls are temporarily unavailable.",
    );
  if (!limit.enabled)
    throw new AiUsageError(
      503,
      "operation_disabled",
      "This AI feature is temporarily unavailable.",
    );

  const { data, error } = await db.rpc("reserve_ai_usage", {
    // Sent only when configured; NULL/absent = no global limit (previous behavior).
    ...(limit.global_max_concurrent != null
      ? { p_global_max_concurrent: limit.global_max_concurrent }
      : {}),
    p_user_id: input.userId,
    p_operation: input.operation,
    p_model: input.model,
    p_request_hash: input.requestHash ?? "",
    p_daily_limit: limit.daily_limit,
    p_monthly_limit: limit.monthly_limit,
    p_premium_daily_limit: limit.premium_daily_limit,
    p_premium_monthly_limit: limit.premium_monthly_limit,
    p_min_interval_seconds: limit.min_interval_seconds,
    p_max_concurrent: limit.max_concurrent,
  });
  const reservation = data?.[0];
  if (error || !reservation)
    throw new AiUsageError(
      503,
      "limits_unavailable",
      "AI usage controls are temporarily unavailable.",
    );
  if (!reservation.allowed) {
    const messages: Record<string, string> = {
      daily_limit: "You reached today's AI limit. Please try again tomorrow.",
      monthly_limit: "You reached this month's AI limit.",
      concurrent_limit: "Another AI request is already running. Please wait a moment.",
      rate_limit: "Please wait a moment before trying again.",
      global_concurrency_limit: "O serviço está ocupado no momento. Tente novamente em instantes.",
    };
    throw new AiUsageError(
      429,
      reservation.reason ?? "usage_limit",
      messages[reservation.reason ?? ""] ?? "AI usage is temporarily limited.",
      reservation.retry_after_seconds,
    );
  }
  return { eventId: reservation.event_id, startedAt: Date.now() };
}

/** Refusals worth a short wait instead of an error: the previous request of the
 *  same kind is closing (its record is written in the background just after
 *  the answer) or the minimum interval has not passed yet. */
const WAITABLE_REFUSALS = new Set(["concurrent_limit", "rate_limit"]);
const MAX_RESERVATION_WAIT_MS = 8_000;

/**
 * reserveAiUsage, but a "one request at a time" or "too quickly" refusal waits
 * a few seconds and tries again (at most 8 s in all) before reaching the
 * student, so a request that follows another never fails on the closing race.
 */
export async function reserveAiUsageWithWait(
  input: Parameters<typeof reserveAiUsage>[0],
): Promise<UsageTicket> {
  const started = Date.now();
  for (;;) {
    try {
      return await reserveAiUsage(input);
    } catch (error) {
      if (!(error instanceof AiUsageError) || !WAITABLE_REFUSALS.has(error.code)) throw error;
      const waitMs = Math.max(1, error.retryAfter || 2) * 1000;
      if (Date.now() - started + waitMs > MAX_RESERVATION_WAIT_MS) throw error;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      // Later attempts re-check abandoned records as well.
      input = { ...input, abandonedReleased: false };
    }
  }
}

import { estimateAiCost } from "./aiPricing";

export { AI_MODEL_PRICING, estimateAiCost } from "./aiPricing";

export async function finishAiUsage(
  ticket: UsageTicket,
  result: {
    success: boolean;
    errorCode?: string;
    errorMessage?: string;
    inputTokens?: number;
    outputTokens?: number;
    /** The model that actually answered (a fallback), replacing the reserved one. */
    model?: string;
    /** When the first text or audio reached the student (streaming calls). */
    firstChunkAt?: number;
  },
) {
  const db = await admin();
  let estimatedCost: number | null = null;
  if (typeof result.inputTokens === "number" && typeof result.outputTokens === "number") {
    const { data } = result.model
      ? { data: { model: result.model } }
      : await db.from("ai_usage_events").select("model").eq("id", ticket.eventId).maybeSingle();
    estimatedCost = estimateAiCost(data?.model, result.inputTokens, result.outputTokens);
  }
  const { error: closeError } = await db
    .from("ai_usage_events")
    .update({
      status: result.success ? "completed" : "error",
      success: result.success,
      duration_ms: Math.max(0, Date.now() - ticket.startedAt),
      input_tokens: result.inputTokens ?? null,
      output_tokens: result.outputTokens ?? null,
      estimated_cost: estimatedCost,
      error_code: result.errorCode ?? null,
      error_message: result.errorMessage?.slice(0, 500) ?? null,
      ...(result.model ? { model: result.model } : {}),
      completed_at: new Date().toISOString(),
    })
    .eq("id", ticket.eventId);
  // A failed close used to be silent and left the record "pending", which
  // blocks the student's next request; now it reaches the Admin's server
  // errors (scrubbed by the error-capture sink).
  if (closeError) console.error(`AI usage record could not be closed: ${closeError.message}`);
  if (result.firstChunkAt) {
    // Separate write: first_chunk_ms comes from migration 0045, which Lovable
    // applies on request. Until it exists this update fails on its own and is
    // ignored, so the usage record above is never affected.
    const firstChunkMs = Math.max(0, result.firstChunkAt - ticket.startedAt);
    await db
      .from("ai_usage_events")
      .update({ first_chunk_ms: firstChunkMs })
      .eq("id", ticket.eventId)
      .then(
        () => undefined,
        () => undefined,
      );
  }
}

export async function readAiCache(cacheKey: string): Promise<string | null> {
  const db = await admin();
  const { data } = await db
    .from("ai_response_cache")
    .select("response_text, hit_count")
    .eq("cache_key", cacheKey)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!data) return null;
  // The hit counter is bookkeeping: it finishes after the answer is returned.
  const { keepAlive } = await import("./keepAlive.server");
  void keepAlive(
    Promise.resolve(
      db
        .from("ai_response_cache")
        .update({ hit_count: data.hit_count + 1, last_hit_at: new Date().toISOString() })
        .eq("cache_key", cacheKey),
    ),
  );
  return data.response_text;
}

/**
 * Counts one shared-Storage TTS cache hit in ai_response_cache, the same
 * table the Admin cache card already sums, so TTS hits stop being invisible
 * (they used to live only in Storage and in the server log). Bookkeeping
 * only: it runs after the audio answer, never blocks it and never throws.
 * The increment is a compare-and-swap on hit_count, retried a few times, so
 * simultaneous hits do not overwrite each other.
 */
export function countTtsCacheHit(model: string): void {
  const record = async () => {
    const db = await admin();
    const cacheKey = ttsCacheHitCounterKey(model);
    // Far future, refreshed on every hit: the counter must survive any
    // expired-entry cleanup and is never read back as a cached answer.
    const expiresAt = () => new Date(Date.now() + 10 * 365 * 86_400_000).toISOString();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data } = await db
        .from("ai_response_cache")
        .select("hit_count")
        .eq("cache_key", cacheKey)
        .maybeSingle();
      if (!data) {
        const { error } = await db.from("ai_response_cache").insert({
          cache_key: cacheKey,
          operation: "tts",
          model,
          response_text: "",
          expires_at: expiresAt(),
          hit_count: 1,
          last_hit_at: new Date().toISOString(),
        });
        if (!error) return;
        continue; // Another hit created the counter first; count on top of it.
      }
      const { data: updated } = await db
        .from("ai_response_cache")
        .update({
          hit_count: data.hit_count + 1,
          last_hit_at: new Date().toISOString(),
          expires_at: expiresAt(),
        })
        .eq("cache_key", cacheKey)
        .eq("hit_count", data.hit_count)
        .select("cache_key");
      if (updated && updated.length > 0) return;
    }
  };
  void import("./keepAlive.server").then(
    ({ keepAlive }) => keepAlive(record().catch(() => undefined)),
    () => undefined,
  );
}

export async function writeAiCache(input: {
  cacheKey: string;
  operation: AiOperation;
  model: string;
  responseText: string;
  ttlSeconds: number;
}) {
  if (input.ttlSeconds <= 0) return;
  const db = await admin();
  await db.from("ai_response_cache").upsert({
    cache_key: input.cacheKey,
    operation: input.operation,
    model: input.model,
    response_text: input.responseText,
    expires_at: new Date(Date.now() + input.ttlSeconds * 1000).toISOString(),
  });
}

export async function operationCacheTtl(operation: AiOperation): Promise<number> {
  const db = await admin();
  const { data } = await db
    .from("ai_limits")
    .select("cache_ttl_seconds")
    .eq("operation", operation)
    .maybeSingle();
  return data?.cache_ttl_seconds ?? 0;
}
