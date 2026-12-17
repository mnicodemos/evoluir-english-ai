// Admin panel backend. Authorization happens server-side only through the
// existing user_roles/has_role database authority.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { latencyByDay } from "@/lib/aiLatencyTrend";
import { estimateAiCost } from "@/lib/aiPricing";
import { studyToday } from "@/lib/today";
import { sessionDurationMinutes } from "@/lib/sessionHeartbeat";
import { assertCampaignDeliveryCanStart } from "@/lib/email-templates/campaign-delivery";

async function hasAdminRole(
  supabase: {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: "admin" },
    ) => PromiseLike<{ data: boolean | null; error: unknown }>;
  },
  userId: string,
) {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  return error === null && data === true;
}

export const isAdminUser = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({
    isAdmin: await hasAdminRole(context.supabase, context.userId),
  }));

/** Failure alerts (scheduled pushes and AI calls) for the Admin "Alerts" box. */
export const getOpsAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadOpsAlerts } = await import("@/lib/opsAlerts.server");
    return loadOpsAlerts(supabaseAdmin, new Date(), { includeProduct: true });
  });

export const dismissOpsAlerts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ alertKeys: z.array(z.string().min(1).max(500)).min(1).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("admin_alert_dismissals").upsert(
      data.alertKeys.map((alert_key) => ({
        alert_key,
        dismissed_by: context.userId,
        dismissed_at: new Date().toISOString(),
      })),
      { onConflict: "alert_key" },
    );
    if (error) throw error;
    return { dismissed: data.alertKeys.length };
  });

export const listRegisteredUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, name, email, created_at, plan, plan_expires_at, level")
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    // E2E accounts are excluded centrally so they do not enter any student view
    // that consumes this canonical roster.
    const excludedTestAliases = ["lmnicodemos+e2e1", "lmnicodemos+e2e2"];
    const students = (data ?? []).filter((row) => {
      const email = (row.email ?? "").toLowerCase();
      return !excludedTestAliases.some((alias) => email.includes(alias));
    });
    const ids = students.map((row) => row.id);
    const now = new Date();

    const [{ data: entitlements }, { data: grants }, { data: skillRows }, authUsers] =
      await Promise.all([
        ids.length
          ? supabaseAdmin
              .from("entitlements")
              .select("user_id, expires_at, revoked_at")
              .in("user_id", ids)
              .eq("plan", "premium")
          : Promise.resolve({
              data: [] as {
                user_id: string;
                expires_at: string | null;
                revoked_at: string | null;
              }[],
            }),
        ids.length
          ? supabaseAdmin
              .from("premium_campaign_grants")
              .select("user_id, expires_at")
              .in("user_id", ids)
          : Promise.resolve({ data: [] }),
        ids.length
          ? supabaseAdmin
              .from("current_skill_profile")
              .select("user_id, cefr_level")
              .in("user_id", ids)
          : Promise.resolve({
              data: [] as { user_id: string | null; cefr_level: string | null }[],
            }),
        supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);

    const premiumUntil = new Map<string, string | null>();
    for (const row of entitlements ?? []) {
      if (row.revoked_at) continue;
      if (row.expires_at && new Date(row.expires_at) <= now) continue;
      const current = premiumUntil.get(row.user_id);
      if (current === null) continue;
      premiumUntil.set(
        row.user_id,
        !row.expires_at ? null : current && current > row.expires_at ? current : row.expires_at,
      );
    }
    const campaign = new Set(((grants ?? []) as { user_id: string }[]).map((row) => row.user_id));
    // Session heartbeats (migration 0127) feed "Time in last login"; before
    // the migration is applied the read fails and the column keeps its
    // "Not tracked yet" fallback instead of breaking the panel.
    const sessionMinutes = new Map<string, number | null>();
    if (ids.length) {
      // The table is not in the generated DB types yet.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: heartbeatRows, error: heartbeatError } = await (supabaseAdmin as any)
        .from("user_session_heartbeats")
        .select("user_id, accumulated_seconds")
        .in("user_id", ids);
      if (!heartbeatError) {
        for (const row of heartbeatRows ?? []) {
          sessionMinutes.set(row.user_id, sessionDurationMinutes(row.accumulated_seconds));
        }
      }
    }
    const lastLogin = new Map(
      (authUsers.data?.users ?? []).map((user) => [user.id, user.last_sign_in_at ?? null]),
    );
    const levels = new Map<string, string>();
    const levelRank = ["A1", "A2", "B1", "B2", "C1", "C2"];
    for (const row of skillRows ?? []) {
      if (!row.user_id || !row.cefr_level) continue;
      const level = row.cefr_level.toUpperCase();
      const current = levels.get(row.user_id);
      if (!current || levelRank.indexOf(level) > levelRank.indexOf(current)) {
        levels.set(row.user_id, level);
      }
    }

    return {
      total: students.length,
      users: students.map((row) => {
        const profilePremium =
          row.plan === "premium" && (!row.plan_expires_at || new Date(row.plan_expires_at) > now);
        const premium = premiumUntil.has(row.id) || profilePremium;
        return {
          id: row.id,
          name: row.name,
          email: row.email ?? "",
          createdAt: row.created_at,
          plan: premium ? ("premium" as const) : ("free" as const),
          premiumUntil: premium
            ? (premiumUntil.get(row.id) ?? (profilePremium ? row.plan_expires_at : null))
            : null,
          campaign: campaign.has(row.id),
          lastLoginAt: lastLogin.get(row.id) ?? null,
          currentLevel: levels.get(row.id) ?? row.level ?? null,
          lastLoginDurationMinutes: sessionMinutes.get(row.id) ?? null,
        };
      }),
    };
  });

// Static facts read from the current code (not from the database), so the panel
// can show them next to the measured numbers. "primary" = main path in code.
const OPERATION_FACTS: Record<string, { label: string; streaming: string; path: string }> = {
  talking: {
    label: "AI Speaking",
    streaming: "Yes",
    path: "Primary: Gemini (personal key) · opener and streamed reply",
  },
  teacher: { label: "AI Teacher", streaming: "No", path: "Primary: Gemini (personal key)" },
  transcription: {
    label: "Transcription",
    streaming: "Yes",
    path: "Primary: Gemini (personal key)",
  },
  tts: { label: "TTS", streaming: "Yes", path: "Primary: Gemini (personal key)" },
  writing_correction: { label: "Writing / Correction", streaming: "No", path: "Primary: Gemini" },
  dictionary: { label: "Dictionary", streaming: "No", path: "Primary: Gemini" },
  vocabulary_generation: { label: "Vocabulary", streaming: "No", path: "Primary: Gemini" },
  quiz_generation: { label: "Quiz", streaming: "No", path: "Primary: Gemini" },
  lesson_generation: { label: "Lesson Generation", streaming: "No", path: "Primary: Gemini" },
  chat: { label: "Chat", streaming: "No", path: "Primary: Gemini" },
};

function providerOf(model: string) {
  return model.includes("/") ? "Lovable AI" : "Gemini (personal key)";
}

// Older transcription rows stored a Lovable answer under the reserved Gemini
// name, so a plain model name cannot name the provider; a Lovable fallback is
// recorded as its own model from 2026-10-06 on.
function benchmarkProviderOf(operation: string, model: string) {
  if (operation === "transcription" && !model.includes("/")) {
    return "N/D — provider não registrado";
  }
  return providerOf(model);
}

type BenchmarkUsageRow = {
  operation: string;
  model: string;
  success: boolean | null;
  duration_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  estimated_cost: number | null;
  error_code?: string | null;
  /** Time to the first word / sound (streaming calls; migration 0045). */
  first_chunk_ms?: number | null;
};

type BenchmarkCacheRow = {
  operation: string;
  model: string;
  hit_count: number;
  expires_at: string;
};

/**
 * Cost of one call, computed now from its tokens with the current price table
 * (a price added or corrected later, e.g. gemini-3.6-flash on 2026-10-09 from
 * the owner's Google billing, re-prices earlier calls too); the stored estimate
 * is only used when the model has no price in the table.
 */
function rowCost(row: BenchmarkUsageRow): number | null {
  return estimateAiCost(row.model, row.input_tokens, row.output_tokens) ?? row.estimated_cost;
}

function isCancellation(row: BenchmarkUsageRow): boolean {
  return row.error_code === "cancelled" || row.error_code === "abandoned";
}

/** Same rule as the AI Usage tab: limits and cancellations are not failures. */
function isRealError(row: BenchmarkUsageRow): boolean {
  if (row.success !== false || isCancellation(row)) return false;
  const code = row.error_code ?? "";
  return !(code === "concurrent_limit" || code === "rate_limit" || code.endsWith("_limit"));
}

/** Measured cost, how many calls it covers, and the average per measured call. */
function costSummary(rows: BenchmarkUsageRow[]) {
  const costs = rows.map(rowCost).filter((cost): cost is number => cost !== null);
  const estimatedCost = costs.length ? costs.reduce((sum, cost) => sum + cost, 0) : null;
  const costPerCall = estimatedCost === null ? null : estimatedCost / costs.length;
  return {
    estimatedCost,
    costCoverage: costs.length,
    projectedCost1k: costPerCall === null ? null : costPerCall * 1_000,
    projectedCost10k: costPerCall === null ? null : costPerCall * 10_000,
    projectedCost100k: costPerCall === null ? null : costPerCall * 100_000,
  };
}

function sumMeasured(values: Array<number | null>): number | null {
  const measured = values.filter((value): value is number => typeof value === "number");
  return measured.length ? measured.reduce((sum, value) => sum + value, 0) : null;
}

function percentile(sorted: number[], value: number): number | null {
  if (sorted.length < 10) return null;
  const index = (sorted.length - 1) * value;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return Math.round(sorted[lower] ?? 0);
  const lowerValue = sorted[lower] ?? 0;
  const upperValue = sorted[upper] ?? lowerValue;
  return Math.round(lowerValue + (upperValue - lowerValue) * (index - lower));
}

export function aggregateCostPerformance(
  rows: BenchmarkUsageRow[],
  cacheRows: BenchmarkCacheRow[],
) {
  const cacheByGroup = new Map<string, { hits: number; activeEntries: number }>();
  const now = Date.now();
  for (const row of cacheRows) {
    const key = `${row.operation}\u0000${row.model}`;
    const current = cacheByGroup.get(key) ?? { hits: 0, activeEntries: 0 };
    current.hits += row.hit_count;
    if (Date.parse(row.expires_at) > now) current.activeEntries += 1;
    cacheByGroup.set(key, current);
  }

  const groups = new Map<string, BenchmarkUsageRow[]>();
  for (const row of rows) {
    // AI Speaking mixes the opener (one plain call) and the streamed replies;
    // replies carry a first-word time, so they get their own line.
    const phase = row.operation === "talking" && row.first_chunk_ms != null ? "reply" : "";
    const key = `${row.operation}\u0000${row.model}\u0000${phase}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  const comparisons = [...groups.entries()]
    .map(([key, groupRows]) => {
      const [operation = "", model = "", phase = ""] = key.split("\u0000");
      const firstChunks = groupRows
        .map((row) => row.first_chunk_ms)
        .filter((value): value is number => typeof value === "number")
        .sort((a, b) => a - b);
      const durations = groupRows
        .map((row) => row.duration_ms)
        .filter((value): value is number => typeof value === "number")
        .sort((a, b) => a - b);
      const inputTokens = sumMeasured(groupRows.map((row) => row.input_tokens));
      const outputTokens = sumMeasured(groupRows.map((row) => row.output_tokens));
      const cost = costSummary(groupRows);
      const cache = cacheByGroup.get(`${operation}\u0000${model}`) ?? {
        hits: 0,
        activeEntries: 0,
      };
      const realErrors = groupRows.filter(isRealError).length;
      return {
        operation,
        // The Lovable AI rows are the fallback path, so they read as such
        // instead of a second, unexplained line for the same operation.
        label: `${OPERATION_FACTS[operation]?.label ?? operation}${phase ? " · reply (streaming)" : ""}${
          model.includes("/") ? " · reserva (Lovable)" : ""
        }`,
        provider: benchmarkProviderOf(operation, model),
        model,
        calls: groupRows.length,
        inputTokens,
        outputTokens,
        totalTokens:
          inputTokens === null || outputTokens === null ? null : inputTokens + outputTokens,
        tokenCoverage: groupRows.filter(
          (row) => row.input_tokens !== null || row.output_tokens !== null,
        ).length,
        avgMs: durations.length
          ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length)
          : null,
        totalDurationMs: durations.length ? durations.reduce((sum, value) => sum + value, 0) : null,
        medianMs: percentile(durations, 0.5),
        p95Ms: percentile(durations, 0.95),
        errors: realErrors,
        errorRate: groupRows.length ? (realErrors / groupRows.length) * 100 : null,
        blocked: groupRows.filter(
          (row) => row.success === false && !isRealError(row) && !isCancellation(row),
        ).length,
        timeouts: groupRows.filter((row) => row.error_code === "timeout").length,
        cancellations: groupRows.filter(
          (row) => row.error_code === "cancelled" || row.error_code === "abandoned",
        ).length,
        errorTypes: Object.entries(
          groupRows.reduce<Record<string, number>>((counts, row) => {
            if (row.success === false) {
              const code = row.error_code ?? "unknown";
              counts[code] = (counts[code] ?? 0) + 1;
            }
            return counts;
          }, {}),
        )
          .sort((a, b) => b[1] - a[1])
          .map(([code, count]) => `${code} (${count})`),
        firstTokenMs: null,
        // Median time to the first word / sound, and how many calls measured it.
        firstChunkMs: firstChunks.length
          ? Math.round(firstChunks[Math.floor((firstChunks.length - 1) / 2)]!)
          : null,
        firstChunkCount: firstChunks.length,
        retries: null,
        fallback: null,
        cacheHits: cache.hits,
        activeCacheEntries: cache.activeEntries,
        cacheMisses: operation === "dictionary" ? groupRows.length : null,
        cacheHitRate: null,
        // Estimated saving: cumulative hits times the average measured cost
        // of one call of this operation/model in the period. Null until both
        // a hit and a measured call exist, never invented from nothing.
        cacheSavings:
          cache.hits > 0 && cost.estimatedCost !== null && cost.costCoverage > 0
            ? cache.hits * (cost.estimatedCost / cost.costCoverage)
            : null,
        lovableCredits: null,
        ...cost,
      };
    })
    .sort((a, b) => b.calls - a.calls);

  const measuredDurations = rows
    .map((row) => row.duration_ms)
    .filter((value): value is number => typeof value === "number");
  const cost = costSummary(rows);
  return {
    calls: rows.length,
    operations: new Set(rows.map((row) => row.operation)).size,
    avgMs: measuredDurations.length
      ? Math.round(
          measuredDurations.reduce((sum, value) => sum + value, 0) / measuredDurations.length,
        )
      : null,
    errorRate: rows.length ? (rows.filter(isRealError).length / rows.length) * 100 : null,
    cacheHits: cacheRows.reduce((sum, row) => sum + row.hit_count, 0),
    // Hits of operations with no call in the period (a cached answer makes no
    // call), so the card and the table add up (user request).
    cacheHitsOutsideTable:
      cacheRows.reduce((sum, row) => sum + row.hit_count, 0) -
      comparisons.reduce((sum, row) => sum + row.cacheHits, 0),
    activeCacheEntries: cacheRows.filter((row) => Date.parse(row.expires_at) > now).length,
    // Sum of the per-operation estimated savings that could be measured.
    cacheSavings: comparisons.some((row) => row.cacheSavings !== null)
      ? comparisons.reduce((sum, row) => sum + (row.cacheSavings ?? 0), 0)
      : null,
    lovableCredits: null,
    ...cost,
    comparisons,
  };
}

/** Read-only aggregation of the existing ai_usage_events table. Runs only on admin request. */
export const getAiUsageSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ days: z.number().int().min(1).max(90) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - data.days * 86_400_000).toISOString();
    const { data: rows, error } = await supabaseAdmin
      .from("ai_usage_events")
      .select(
        "operation, model, success, status, duration_ms, input_tokens, output_tokens, estimated_cost, error_code, created_at",
      )
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) throw error;
    const { data: limitRows } = await supabaseAdmin
      .from("ai_limits")
      .select("operation, global_max_concurrent");
    const globalLimit = new Map(
      (limitRows ?? []).map((l) => [l.operation, l.global_max_concurrent] as const),
    );

    type Agg = {
      operation: string;
      calls: number;
      ok: number;
      errors: number;
      timeouts: number;
      cancelled: number;
      blocked: number;
      durations: number[];
      withTokens: number;
      inputTokens: number;
      outputTokens: number;
      models: Set<string>;
      errorCodes: Record<string, number>;
      /** Latest occurrence of each error code (ISO), to tell old from current problems. */
      errorLastSeen: Record<string, string>;
    };
    const map = new Map<string, Agg>();
    for (const r of rows ?? []) {
      let a = map.get(r.operation);
      if (!a) {
        a = {
          operation: r.operation,
          calls: 0,
          ok: 0,
          errors: 0,
          timeouts: 0,
          cancelled: 0,
          blocked: 0,
          durations: [],
          withTokens: 0,
          inputTokens: 0,
          outputTokens: 0,
          models: new Set(),
          errorCodes: {},
          errorLastSeen: {},
        };
        map.set(r.operation, a);
      }
      a.calls++;
      a.models.add(r.model);
      if (r.success) a.ok++;
      else if (r.success === false) {
        const code = r.error_code ?? "unknown";
        a.errorCodes[code] = (a.errorCodes[code] ?? 0) + 1;
        if (!a.errorLastSeen[code] || r.created_at > a.errorLastSeen[code]!)
          a.errorLastSeen[code] = r.created_at;
        if (code === "timeout") a.timeouts++;
        // Three separate outcomes, so Calls = OK + Errors + Cancelled + Blocked:
        // blocked = refused before calling the AI (the app waits and retries),
        // cancelled = the student left or the request was cut, errors = real failures.
        if (code === "cancelled" || code === "abandoned") a.cancelled++;
        else if (code === "concurrent_limit" || code === "rate_limit" || code.endsWith("_limit"))
          a.blocked++;
        else a.errors++;
      }
      if (typeof r.duration_ms === "number") a.durations.push(r.duration_ms);
      if (typeof r.input_tokens === "number" || typeof r.output_tokens === "number") {
        a.withTokens++;
        a.inputTokens += r.input_tokens ?? 0;
        a.outputTokens += r.output_tokens ?? 0;
      }
    }

    const operations = [...map.values()]
      .map((a) => {
        const d = [...a.durations].sort((x, y) => x - y);
        const facts = OPERATION_FACTS[a.operation];
        const models = [...a.models];
        return {
          operation: a.operation,
          label: facts?.label ?? a.operation,
          calls: a.calls,
          ok: a.ok,
          errors: a.errors,
          timeouts: a.timeouts,
          cancelled: a.cancelled,
          blocked: a.blocked,
          topErrors: Object.entries(a.errorCodes)
            .sort((x, y) => y[1] - x[1])
            .slice(0, 3)
            .map(([code, n]) => {
              const last = a.errorLastSeen[code];
              return last
                ? `${code} (${n}, last ${studyToday(new Date(last)).slice(5)})`
                : `${code} (${n})`;
            }),
          avgMs: d.length ? Math.round(d.reduce((s, v) => s + v, 0) / d.length) : null,
          p95Ms: d.length ? d[Math.min(d.length - 1, Math.floor(d.length * 0.95))] : null,
          maxMs: d.length ? d[d.length - 1] : null,
          // Tokens only count calls that actually reported them; null = not measured.
          callsWithTokens: a.withTokens,
          inputTokens: a.withTokens ? a.inputTokens : null,
          outputTokens: a.withTokens ? a.outputTokens : null,
          models,
          providers: [...new Set(models.map(providerOf))],
          globalMaxConcurrent: globalLimit.get(a.operation) ?? null,
          streaming: facts?.streaming ?? null,
          path: facts?.path ?? null,
        };
      })
      .sort((x, y) => y.calls - x.calls);

    const trend = latencyByDay(rows ?? []);
    // Same measured cost as the Cost & Performance tab (user request: the two
    // tabs must agree), instead of "not determinable".
    const cost = costSummary((rows ?? []) as BenchmarkUsageRow[]);
    return {
      days: data.days,
      totalCalls: (rows ?? []).length,
      estimatedCost: cost.estimatedCost,
      costCoverage: cost.costCoverage,
      truncated: (rows ?? []).length >= 10000,
      operations,
      latencyTrend: {
        days: trend.days,
        operations: trend.operations.map((entry) => ({
          ...entry,
          label: OPERATION_FACTS[entry.operation]?.label ?? entry.operation,
        })),
      },
    };
  });

/** Economic and technical benchmark. Read-only and loaded only when its admin tab is opened. */
export const getAiCostPerformance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ days: z.number().int().min(1).max(90) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - data.days * 86_400_000).toISOString();
    const usageColumns =
      "operation, model, success, duration_ms, input_tokens, output_tokens, estimated_cost, error_code";
    const readUsage = (columns: string) =>
      supabaseAdmin
        .from("ai_usage_events")
        .select(columns)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(10000);
    const [withFirstChunk, { data: cacheRows, error: cacheError }] = await Promise.all([
      readUsage(`${usageColumns}, first_chunk_ms`),
      supabaseAdmin
        .from("ai_response_cache")
        .select("operation, model, hit_count, expires_at")
        .limit(10000),
    ]);
    // first_chunk_ms arrives with migration 0045; until it is applied, read without it.
    const usage = withFirstChunk.error ? await readUsage(usageColumns) : withFirstChunk;
    if (usage.error) throw usage.error;
    const rows = (usage.data ?? []) as unknown as BenchmarkUsageRow[];
    if (cacheError) throw cacheError;
    return {
      days: data.days,
      truncated: (rows ?? []).length >= 10000,
      ...aggregateCostPerformance(rows ?? [], cacheRows ?? []),
    };
  });

/**
 * Admin-only experiment: writes the same path lesson twice, with the current
 * Gemini settings and with the thinking step off, and reports time and how the
 * content validates. Nothing is saved and no student sees it; it exists to
 * judge quality before turning the fast mode on for lessons.
 */
export const compareLessonGeneration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ key: z.string().min(3).max(40) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { findCurriculumLesson } = await import("@/lib/curriculum");
    const plan = findCurriculumLesson(data.key);
    if (!plan) throw new Error("Unknown lesson key.");
    const { lessonGenerationRequest, checkLessonContent, jsonValue } =
      await import("@/lib/curriculumContent.server");
    const { callGemini } = await import("@/lib/gemini.server");
    const { messages } = lessonGenerationRequest(plan);

    const run = async (fast: boolean) => {
      const started = Date.now();
      const measured: { outputTokens: number | null } = { outputTokens: null };
      try {
        const raw = await callGemini(
          messages,
          true,
          (usage) => {
            measured.outputTokens = usage.outputTokens ?? null;
          },
          AbortSignal.timeout(90_000),
          fast ? { fast: true } : {},
        );
        const ms = Date.now() - started;
        if (!raw)
          return {
            ms,
            outputTokens: measured.outputTokens,
            error: "Gemini connection missing",
            check: null,
            content: null,
          };
        return {
          ms,
          outputTokens: measured.outputTokens,
          error: null,
          check: checkLessonContent(raw, plan),
          // Pretty JSON for side-by-side reading in the admin panel.
          content: JSON.stringify(jsonValue(raw), null, 2).slice(0, 60_000),
        };
      } catch (error) {
        return {
          ms: Date.now() - started,
          outputTokens: measured.outputTokens,
          error: error instanceof Error ? error.message : "AI call failed",
          check: null,
          content: null,
        };
      }
    };

    // Both at once, so the comparison takes as long as the slower one.
    const [normal, fast] = await Promise.all([run(false), run(true)]);
    return { key: plan.key, title: plan.title, level: plan.level, normal, fast };
  });

/**
 * Admin-only push check: how many devices are registered (the admin's own and
 * everyone's), and a test notification sent to the admin's own devices with
 * each device's result, to tell a device that never registered from a send
 * that fails or a daily job that does not run.
 */
export const pushDiagnostics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ send: z.boolean() }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { fcmCredentials, sendFcm } = await import("@/lib/fcm.server");
    const [{ data: mine }, { count: allDevices }, { data: everyone }] = await Promise.all([
      supabaseAdmin
        .from("push_tokens")
        .select("token, last_seen_at, created_at")
        .eq("user_id", context.userId)
        .order("last_seen_at", { ascending: false }),
      supabaseAdmin.from("push_tokens").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("push_tokens").select("user_id"),
    ]);
    const configured = !!fcmCredentials();
    const devices = (mine ?? []).map((row) => ({
      token: `…${row.token.slice(-8)}`,
      lastSeenAt: row.last_seen_at,
      createdAt: row.created_at,
      result: null as null | { ok: boolean; status?: number; detail?: string; stale?: boolean },
    }));
    const credentials = fcmCredentials();
    if (data.send && credentials) {
      await Promise.all(
        (mine ?? []).map(async (row, index) => {
          const result = await sendFcm(
            credentials,
            row.token,
            {
              title: "Teste de notificação ✅",
              body: "Se você está vendo isto, as notificações chegam neste aparelho.",
              path: "/dashboard",
            },
            "admin push test",
          );
          devices[index]!.result = result.ok
            ? { ok: true }
            : { ok: false, status: result.status, detail: result.detail, stale: result.stale };
        }),
      );
    }
    return {
      configured,
      myDevices: devices,
      allDevices: allDevices ?? 0,
      usersWithPush: new Set((everyone ?? []).map((row) => row.user_id)).size,
    };
  });

/**
 * Retention: how many students come back the day and the week after signing
 * up. Active days come from what students did (activities, finished lessons,
 * answered AI calls), in São Paulo dates. Admins are left out.
 */
export const getRetention = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadRetention } = await import("@/lib/productMetrics.server");
    return loadRetention(supabaseAdmin);
  });

/**
 * How long students wait for EVO in AI Speaking (last 7 days), measured in the
 * browser from the end of each answer. Null until migration 0050 is applied.
 */
export const getSpeakingWait = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadSpeakingWait } = await import("@/lib/productMetrics.server");
    return loadSpeakingWait(supabaseAdmin);
  });

/** What students want to improve besides English, from the goals they created. */
export const getGoalsReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadGoalsReport } = await import("@/lib/productMetrics.server");
    return loadGoalsReport(supabaseAdmin);
  });

/** Do corrections stick? My mistakes reviewed and answered right, by source. */
export const getMistakeReviewReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadMistakeReviewReport } = await import("@/lib/productMetrics.server");
    return loadMistakeReviewReport(supabaseAdmin);
  });

/** Signup funnel by level and plan: first lesson, D+1, checkout clicks, subscriptions. */
export const getCampaignFunnel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadCampaignFunnel } = await import("@/lib/productMetrics.server");
    return loadCampaignFunnel(supabaseAdmin);
  });

/** Public home funnel: visits, "Começar" clicks and signups (7 and 30 days). */
export const getLandingFunnel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadLandingFunnel } = await import("@/lib/productMetrics.server");
    return loadLandingFunnel(supabaseAdmin);
  });

/**
 * API credit balance (user request): the top-ups the owner recorded and the
 * cost measured on every AI call since the first one (rowCost, the same as
 * Cost & Performance). Missing table (migration 0067 not applied yet) reads
 * as "not set up" instead of failing the tab.
 */
export const getAiCredit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { creditBalance } = await import("@/lib/aiCredit");
    const { data: topups, error } = await supabaseAdmin
      .from("ai_credit_topups")
      .select("id, added_at, amount_usd, note")
      .order("added_at", { ascending: false });
    if (error) return { ready: false as const };
    const list = (topups ?? []).map((row) => ({ ...row, amount_usd: Number(row.amount_usd) }));
    let spent = 0;
    let measuredCalls = 0;
    const since = list.length ? list[list.length - 1]!.added_at : null;
    if (since) {
      // Read in pages: every call since the first top-up counts.
      const PAGE = 1000;
      for (let from = 0; from < 500_000; from += PAGE) {
        const { data: rows, error: usageError } = await supabaseAdmin
          .from("ai_usage_events")
          .select("model, input_tokens, output_tokens, estimated_cost")
          .gte("created_at", since)
          .order("created_at", { ascending: true })
          .range(from, from + PAGE - 1);
        if (usageError) break;
        for (const row of rows ?? []) {
          const cost = rowCost(row as BenchmarkUsageRow);
          if (cost !== null) {
            spent += cost;
            measuredCalls += 1;
          }
        }
        if (!rows || rows.length < PAGE) break;
      }
    }
    return { ready: true as const, topups: list, measuredCalls, ...creditBalance(list, spent) };
  });

export const addAiCreditTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        amountUsd: z.number().positive().max(100_000),
        addedAt: z.string().datetime().optional(),
        note: z.string().trim().max(200).optional(),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("ai_credit_topups").insert({
      amount_usd: data.amountUsd,
      ...(data.addedAt ? { added_at: data.addedAt } : {}),
      note: data.note || null,
      created_by: context.userId,
    });
    if (error) throw new Error("The top-up could not be saved");
    return { ok: true };
  });

export const deleteAiCreditTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("ai_credit_topups").delete().eq("id", data.id);
    if (error) throw new Error("The top-up could not be removed");
    return { ok: true };
  });

// ------------------------------------------------------------- Lesson videos
// Summary videos are Vimeo only (owner decision, 2026-10-29). The approved copy
// a lesson may still have in lesson_videos (migration 0081) is removed with
// its link; the old YouTube search tab was removed (cleanup, 2026-10-30).

type LessonVideosTable = {
  from: (table: string) => {
    delete: () => {
      eq: (column: string, value: string) => Promise<{ error: { message: string } | null }>;
    };
  };
};

const lessonVideoLevel = z.enum(["a1", "a2", "b1", "b2", "c1", "c2", "business"]);

/**
 * The lessons of one Admin → Vídeos tab: a CEFR level, or the Business
 * English track (owner request, 2026-10-26), whose keys ("biz-u1-l1") are the
 * same at every level, so one video serves B1 to C2.
 */
async function videoTabLessons(level: z.infer<typeof lessonVideoLevel>) {
  if (level === "business") {
    const { getBusinessCourse } = await import("@/lib/businessCourse");
    return getBusinessCourse("b1");
  }
  const { getCurriculum } = await import("@/lib/curriculum");
  return getCurriculum(level);
}

// Summary videos follow the lesson-video path: public.lessons.video_url (removing
// one also clears its approved copy in lesson_videos).
export const getSummaryVideoLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ level: lessonVideoLevel }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const curriculum = await videoTabLessons(data.level);
    const keys = curriculum.map((plan) => plan.key);
    const { data: rows, error } = await supabaseAdmin
      .from("lessons")
      .select("curriculum_key, video_url")
      .in("curriculum_key", keys)
      .order("id");
    if (error) throw new Error("The Summary video links could not be loaded");

    return curriculum.map((plan) => {
      const copies = (rows ?? []).filter((row) => row.curriculum_key === plan.key);
      const urlCounts = new Map<string, number>();
      for (const copy of copies) {
        if (copy.video_url) urlCounts.set(copy.video_url, (urlCounts.get(copy.video_url) ?? 0) + 1);
      }
      const videoUrl = [...urlCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return {
        key: plan.key,
        unit: plan.unit,
        unitTitle: plan.unitTitle,
        position: plan.position,
        title: plan.title,
        videoUrl,
        copies: copies.length,
        copiesWithVideo: copies.filter((copy) => Boolean(copy.video_url)).length,
        hasConflictingLinks: urlCounts.size > 1,
      };
    });
  });

export const saveSummaryVideoLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({ key: z.string().min(3).max(40), url: z.string().trim().min(10).max(300) })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { findCurriculumLesson } = await import("@/lib/curriculum");
    const { findBusinessLesson } = await import("@/lib/businessCourse");
    const { canonicalVimeoUrl } = await import("@/lib/lessonVideoReport");
    if (!findCurriculumLesson(data.key) && !findBusinessLesson(data.key, "b1")) {
      throw new Error("Unknown lesson");
    }
    // Lesson videos are Vimeo only (owner decision, 2026-10-29: YouTube links removed).
    const url = canonicalVimeoUrl(data.url);
    if (!url) throw new Error("Cole um link válido do Vimeo.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: updatedRows, error } = await supabaseAdmin
      .from("lessons")
      .update({ video_url: url })
      .eq("curriculum_key", data.key)
      .select("id");
    if (error) throw new Error("The Summary video link could not be saved");

    // A summary video must be configurable before a student opens/unlocks the
    // lesson. If no lesson row exists yet, create a minimal owner-managed row
    // in the same lessons source; the student's own lesson is still generated
    // by the existing learning flow when they open it.
    if (!updatedRows?.length) {
      const plan = findCurriculumLesson(data.key) ?? findBusinessLesson(data.key, "b1");
      if (!plan) throw new Error("Unknown lesson");
      const { error: insertError } = await supabaseAdmin.from("lessons").insert({
        title: plan.title,
        category: plan.category,
        level: plan.level,
        objective: plan.objective,
        summary: "",
        transcript: "",
        transcript_pt: "",
        video_url: url,
        video_duration_seconds: 0,
        sort_order: plan.index ?? 0,
        curriculum_key: data.key,
        unit_number: plan.unit,
        position_in_unit: plan.position,
        skill: plan.skill,
        created_by: context.userId,
        generated: true,
      });
      if (insertError) throw new Error("The Summary video link could not be saved");
    }
    return { ok: true, url, updated: updatedRows?.length ?? 0, created: !updatedRows?.length };
  });

export const deleteSummaryVideoLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ key: z.string().min(3).max(40) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { findCurriculumLesson } = await import("@/lib/curriculum");
    const { findBusinessLesson } = await import("@/lib/businessCourse");
    if (!findCurriculumLesson(data.key) && !findBusinessLesson(data.key, "b1")) {
      throw new Error("Unknown lesson");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("lessons")
      .update({ video_url: null })
      .eq("curriculum_key", data.key);
    if (error) throw new Error("The Summary video link could not be removed");
    // The approved copy in lesson_videos goes too, so no new lesson picks the
    // removed video up again (owner decision, 2026-10-30: Business without
    // videos). Before migration 0081 the table may not exist: ignored.
    await (supabaseAdmin as unknown as LessonVideosTable)
      .from("lesson_videos")
      .delete()
      .eq("curriculum_key", data.key);
    return { ok: true };
  });

// Public dashboard media reads; all writes remain server-side and admin-only.
export const getHomeDashboardImages = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // The settings table is shared with the dashboard and is not in generated DB types yet.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabaseAdmin as any)
    .from("home_media_settings")
    .select("setting_key, image_url");
  if (error) throw new Error("The dashboard images could not be loaded.");

  const result: {
    desktop: string | null;
    evoAvatar: string | null;
    videoCall: string | null;
    league: string | null;
    englishAdventuresAvatar: string | null;
  } = {
    desktop: null,
    evoAvatar: null,
    videoCall: null,
    league: null,
    englishAdventuresAvatar: null,
  };
  for (const row of data ?? []) {
    if (row.setting_key === "desktop") {
      result.desktop = row.image_url;
    } else if (row.setting_key === "evo-avatar") {
      result.evoAvatar = row.image_url;
    } else if (row.setting_key === "video-call") {
      result.videoCall = row.image_url;
    } else if (row.setting_key === "league") {
      result.league = row.image_url;
    } else if (row.setting_key === "english-adventures-avatar") {
      result.englishAdventuresAvatar = row.image_url;
    }
  }
  return result;
});

export const saveHomeDashboardImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        target: z.enum([
          "desktop",
          "evo-avatar",
          "video-call",
          "league",
          "english-adventures-avatar",
        ]),
        dataUrl: z.string().min(100).max(4_300_000),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const match = data.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    const encodedImage = match?.[2];
    if (!match || match[1] !== data.mimeType || !encodedImage) {
      throw new Error("Choose a valid JPG, PNG or WebP image.");
    }
    const bytes = Uint8Array.from(atob(encodedImage), (character) => character.charCodeAt(0));
    if (bytes.byteLength > 3 * 1024 * 1024) {
      throw new Error("The image must be 3 MB or smaller.");
    }
    const extension =
      data.mimeType === "image/jpeg" ? "jpg" : data.mimeType === "image/png" ? "png" : "webp";
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `${data.target}/${Date.now()}.${extension}`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from("dashboard-home-images")
      .upload(path, bytes, {
        contentType: data.mimeType,
        // A new file name per upload, so a long cache never shows an old image.
        cacheControl: "31536000",
        upsert: false,
      });
    if (uploadError) {
      throw new Error("The image could not be uploaded. Please try again.");
    }
    const { data: publicData } = supabaseAdmin.storage
      .from("dashboard-home-images")
      .getPublicUrl(path);
    // The settings table is shared with the dashboard and is not in generated DB types yet.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: saveError } = await (supabaseAdmin as any).from("home_media_settings").upsert({
      setting_key: data.target,
      image_url: publicData.publicUrl,
      updated_at: new Date().toISOString(),
    });
    if (saveError) {
      // The reason reaches the Admin's server errors (owner report, 2026-10-30:
      // the video call image failed with no cause shown).
      console.error(
        `Home image could not be published: ${saveError.code ?? "?"} ${saveError.message ?? ""}`,
      );
      // The 0106 migration includes the dedicated English Adventures avatar key.
      // PostgreSQL 23514 indicates the database CHECK constraint rejected the key.
      if (saveError.code === "23514") {
        throw new Error(
          "A configuração do banco ainda não aceita esta imagem. Execute a migração 0106_home_media_adventure_avatar_key.sql no SQL Editor.",
        );
      }
      throw new Error("The image was uploaded but could not be published.");
    }
    return { ok: true, url: publicData.publicUrl };
  });

/** Shared background track stored in the private Lovable Cloud bucket. */
const SHARED_MUSIC_BUCKET = "evoluir-shared-audio";
const DEFAULT_SHARED_MUSIC_PATH = "Journey of Discovery.mp3";
const SHARED_MUSIC_URL_TTL_SECONDS = 60 * 60;

export const getSharedMusicAsset = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabaseAdmin as any)
      .from("home_media_settings")
      .select("image_url")
      .eq("setting_key", "music-library-main")
      .maybeSingle();
    if (error) throw new Error("The shared music setting could not be loaded.");

    // Store object paths, never permanent public URLs. The existing uploaded
    // track is the fallback until an Admin publishes a replacement.
    const storedPath =
      typeof data?.image_url === "string" && data.image_url.length > 0
        ? data.image_url
        : DEFAULT_SHARED_MUSIC_PATH;
    const { data: signedData, error: signedError } = await supabaseAdmin.storage
      .from(SHARED_MUSIC_BUCKET)
      .createSignedUrl(storedPath, SHARED_MUSIC_URL_TTL_SECONDS);
    if (signedError || !signedData?.signedUrl) {
      console.error(`Shared music signed URL failed: ${signedError?.message ?? "URL unavailable"}`);
      throw new Error(
        "The shared music file could not be accessed. Check that it exists in the private evoluir-shared-audio bucket.",
      );
    }
    return { url: signedData.signedUrl, expiresIn: SHARED_MUSIC_URL_TTL_SECONDS };
  });

type AdventureWelcomeVoice = "roberta" | "arabella";

const ADVENTURE_WELCOME_PATHS: Record<AdventureWelcomeVoice, string> = {
  roberta: "adventures/welcome-roberta.mp3",
  arabella: "adventures/welcome-arabella.mp3",
};

export const getAdventureWelcomeAudio = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ voice: z.enum(["roberta", "arabella"]) }).parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signedData, error } = await supabaseAdmin.storage
      .from(SHARED_MUSIC_BUCKET)
      .createSignedUrl(ADVENTURE_WELCOME_PATHS[data.voice], SHARED_MUSIC_URL_TTL_SECONDS);
    if (error || !signedData?.signedUrl) {
      throw new Error("The selected EVO welcome audio has not been published yet.");
    }
    return { url: signedData.signedUrl, expiresIn: SHARED_MUSIC_URL_TTL_SECONDS };
  });

export const saveAdventureWelcomeAudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        voice: z.enum(["roberta", "arabella"]),
        dataUrl: z.string().min(100).max(14_000_000),
        mimeType: z.literal("audio/mpeg"),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const match = data.dataUrl.match(/^data:audio\/mpeg;base64,([A-Za-z0-9+/=]+)$/);
    if (!match?.[1]) throw new Error("Choose a valid MP3 audio file.");
    const bytes = Uint8Array.from(atob(match[1]), (character) => character.charCodeAt(0));
    if (bytes.byteLength > 10 * 1024 * 1024) throw new Error("The MP3 must be 10 MB or smaller.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage
      .from(SHARED_MUSIC_BUCKET)
      .upload(ADVENTURE_WELCOME_PATHS[data.voice], bytes, {
        contentType: "audio/mpeg",
        cacheControl: "3600",
        upsert: true,
      });
    if (error) {
      console.error(`EVO welcome audio upload failed: ${error.message}`);
      throw new Error("The EVO welcome audio could not be published to the shared audio bucket.");
    }
    return { ok: true };
  });

export const saveSharedMusicAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        dataUrl: z.string().min(100).max(14_000_000),
        mimeType: z.literal("audio/mpeg"),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const match = data.dataUrl.match(/^data:audio\/mpeg;base64,([A-Za-z0-9+/=]+)$/);
    if (!match?.[1]) throw new Error("Choose a valid MP3 file.");
    const bytes = Uint8Array.from(atob(match[1]), (character) => character.charCodeAt(0));
    if (bytes.byteLength > 10 * 1024 * 1024) {
      throw new Error("The MP3 must be 10 MB or smaller.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `tracks/${Date.now()}.mp3`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from(SHARED_MUSIC_BUCKET)
      .upload(path, bytes, {
        contentType: "audio/mpeg",
        cacheControl: "3600",
        upsert: false,
      });
    if (uploadError) {
      console.error(`Shared music upload failed: ${uploadError.message}`);
      throw new Error(
        "The MP3 could not be uploaded to evoluir-shared-audio. Check the bucket and file-size settings.",
      );
    }

    // Keep the private object path in the existing setting. Playback URLs are
    // short-lived and generated on demand for authenticated users.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: saveError } = await (supabaseAdmin as any).from("home_media_settings").upsert({
      setting_key: "music-library-main",
      image_url: path,
      updated_at: new Date().toISOString(),
    });
    if (saveError) {
      console.error(
        `Shared music setting failed: ${saveError.code ?? "?"} ${saveError.message ?? ""}`,
      );
      throw new Error(
        "The MP3 was uploaded, but the shared music setting could not be saved. Check migration 0107.",
      );
    }
    return { ok: true };
  });

/**
 * Why the recovery points table could not be used, in the owner's words: the
 * table missing or not granted to the server (migration 0095 not applied yet)
 * or another failure (owner report, 2026-10-29: the tab only said it failed).
 */
function recoveryPointsError(
  error: { code?: string; message?: string },
  action: "carregados" | "salvo",
): Error {
  console.error(`Admin recovery points failed: ${error.code ?? "?"} ${error.message ?? ""}`);
  const missing =
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    error.code === "42501" ||
    /does not exist|permission denied|schema cache/i.test(error.message ?? "");
  if (missing) {
    return new Error(
      "A tabela dos pontos de recuperação não está pronta. Peça ao chat do Lovable para rodar a migração 0095_admin_recovery_points_grant.sql.",
    );
  }
  return new Error(
    action === "carregados"
      ? "Os pontos de recuperação não puderam ser carregados."
      : "O ponto de recuperação não pôde ser salvo.",
  );
}

/** Admin-only registry of Git recovery checkpoints (metadata, not database backups). */
export const listRecoveryPoints = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // This administrative table is intentionally not exposed through the client Data API.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabaseAdmin as any)
      .from("admin_recovery_points")
      .select(
        "id, title, description, repository, branch_name, commit_sha, source_pr, environment, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw recoveryPointsError(error, "carregados");
    return (data ?? []).map(
      (row: {
        id: string;
        title: string;
        description: string;
        repository: string;
        branch_name: string;
        commit_sha: string;
        source_pr: number | null;
        environment: string;
        created_at: string;
      }) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        repository: row.repository,
        branchName: row.branch_name,
        commitSha: row.commit_sha,
        sourcePr: row.source_pr,
        environment: row.environment,
        createdAt: row.created_at,
      }),
    );
  });

export const createRecoveryPoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().max(2000).default(""),
        branchName: z
          .string()
          .trim()
          .min(1)
          .max(120)
          .regex(/^[A-Za-z0-9._/-]+$/),
        commitSha: z
          .string()
          .trim()
          .regex(/^[0-9a-fA-F]{7,40}$/),
        sourcePr: z.number().int().positive().nullable(),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: saved, error } = await (supabaseAdmin as any)
      .from("admin_recovery_points")
      .insert({
        title: data.title,
        description: data.description,
        repository: "mnicodemos/evoluir-english-ai",
        branch_name: data.branchName,
        commit_sha: data.commitSha.toLowerCase(),
        source_pr: data.sourcePr,
        environment: "Lovable Cloud",
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (error?.code === "23505") {
      throw new Error("Este commit já está registrado como ponto de recuperação.");
    }
    if (error) throw recoveryPointsError(error, "salvo");
    return { ok: true, id: saved.id };
  });

/** Levels with a presentation video: the six CEFR levels and Business English. */
const INTRO_LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2", "business"] as const;

/**
 * The level presentation videos (owner request, 2026-10-31; migration
 * 0097_level_intro_videos): one Vimeo video per level and one for Business.
 * Until 0097 is applied the list says so instead of failing.
 */
export const getLevelIntroVideos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("level_intro_videos")
      .select("level, video_url, updated_at");
    if (error) return { missingMigration: true, videos: {} as Record<string, string> };
    return {
      missingMigration: false,
      videos: Object.fromEntries((data ?? []).map((row) => [row.level, row.video_url])),
    };
  });

export const saveLevelIntroVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ level: z.enum(INTRO_LEVELS), url: z.string().trim().min(10).max(300) }).parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { canonicalVimeoUrl } = await import("@/lib/lessonVideoReport");
    const url = canonicalVimeoUrl(data.url);
    if (!url) throw new Error("Cole um link válido do Vimeo.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("level_intro_videos").upsert({
      level: data.level,
      video_url: url,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.error(`Level intro video could not be saved: ${error.code ?? ""} ${error.message}`);
      throw new Error(
        "Não foi possível salvar. Confira se a migração 0097_level_intro_videos foi aplicada.",
      );
    }
    return { ok: true, url };
  });

export const deleteLevelIntroVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ level: z.enum(INTRO_LEVELS) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("level_intro_videos")
      .delete()
      .eq("level", data.level);
    if (error) throw new Error("Não foi possível remover o vídeo.");
    return { ok: true };
  });

/**
 * Premium extra videos (owner decision, 2026-10-31: by level only; migration
 * 0101_premium_level_videos): any number of Vimeo videos per level, each with
 * its title, listed for Premium students on /learning/videos. Until 0101 is
 * applied the list says so instead of failing.
 */
export const getPremiumVideosAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { selectPremiumVideos } = await import("@/lib/premiumVideos.server");
    const { data, error, kindReady } = await selectPremiumVideos();
    if (error) return { missingMigration: true, kindReady: false, videos: [] };
    return { missingMigration: false, kindReady, videos: data ?? [] };
  });

export const savePremiumVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        level: z.enum(["a1", "a2", "b1", "b2", "c1", "c2"]),
        url: z.string().trim().min(10).max(300),
        title: z.string().trim().min(1).max(120),
        kind: z.enum(["video", "short"]).default("video"),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { canonicalVimeoUrl } = await import("@/lib/lessonVideoReport");
    const { canonicalReelUrl } = await import("@/lib/premiumVideos");
    // A short may be a vertical Vimeo video or an Instagram Reel; a video is Vimeo only.
    const url =
      canonicalVimeoUrl(data.url) ?? (data.kind === "short" ? canonicalReelUrl(data.url) : null);
    if (!url)
      throw new Error(
        data.kind === "short"
          ? "Cole um link válido do Vimeo ou de um Reel do Instagram."
          : "Cole um link válido do Vimeo.",
      );
    const { premiumVideoTable, selectPremiumVideos } = await import("@/lib/premiumVideos.server");
    const { data: existingVideos } = await selectPremiumVideos();
    const nextOrder =
      Math.max(
        0,
        ...(existingVideos ?? [])
          .filter((video) => (video.kind === "short" ? "short" : "video") === data.kind)
          .map((video) => video.sort_order ?? 0),
      ) + 1;
    const { error } = await (
      await premiumVideoTable()
    ).insert({
      level: data.level,
      title: data.title,
      video_url: url,
      sort_order: nextOrder,
      updated_by: context.userId,
      // A regular video leaves the column to its default, so it saves before 0102 too.
      ...(data.kind === "short" ? { kind: "short" } : {}),
    });
    if (error) {
      if (error.code === "23505") throw new Error("Este vídeo já está neste nível.");
      if (data.kind === "short")
        throw new Error(
          "Não foi possível salvar o short. Confira se a migração 0102_premium_video_kind foi aplicada.",
        );
      console.error(`Premium video could not be saved: ${error.code ?? ""} ${error.message}`);
      throw new Error(
        "Não foi possível salvar. Confira se a migração 0101_premium_level_videos foi aplicada.",
      );
    }
    // Each new short notifies the students of its level (owner request, 2026-10-31).
    if (data.kind === "short") {
      const { notifyNewShort } = await import("@/lib/newShortPush.server");
      const push = await notifyNewShort(data.level, data.title);
      return { ok: true, url, push };
    }
    return { ok: true, url, push: null };
  });

/**
 * Turns a saved extra video into a short or back (owner report, 2026-10-31: a
 * short saved with the type left on "Vídeo" sent no push and had no Notificar).
 * Becoming a short sends its push, like saving one. An Instagram Reel can only
 * be a short (migration 0102's check).
 */
export const setPremiumVideoKind = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ id: z.string().uuid(), kind: z.enum(["video", "short"]) }).parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { premiumVideoTable, selectPremiumVideos } = await import("@/lib/premiumVideos.server");
    const { data: videos } = await selectPremiumVideos();
    const video = (videos ?? []).find((row) => row.id === data.id);
    if (!video) throw new Error("Vídeo não encontrado.");
    const { error } = await (
      await premiumVideoTable()
    )
      .update({ kind: data.kind })
      .eq("id", data.id);
    if (error) {
      console.error(
        `Premium video kind could not be changed: ${error.code ?? ""} ${error.message}`,
      );
      throw new Error(
        data.kind === "video"
          ? "Não foi possível mudar para vídeo. Um Reel do Instagram só pode ser Short."
          : "Não foi possível mudar o tipo. Confira se a migração 0102_premium_video_kind foi aplicada.",
      );
    }
    if (data.kind !== "short") return { push: null };
    const { notifyNewShort } = await import("@/lib/newShortPush.server");
    return { push: await notifyNewShort(video.level, video.title) };
  });

/** Sends a short's "new short" push again (Admin → Summary videos, "Notificar"). */
export const notifyPremiumShort = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { selectPremiumVideos } = await import("@/lib/premiumVideos.server");
    const { data: videos } = await selectPremiumVideos();
    const video = (videos ?? []).find((row) => row.id === data.id);
    if (!video) throw new Error("Vídeo não encontrado.");
    if (video.kind !== "short") throw new Error("Só Shorts enviam notificação.");
    const { notifyNewShort } = await import("@/lib/newShortPush.server");
    return notifyNewShort(video.level, video.title);
  });

export const updatePremiumVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        id: z.string().uuid(),
        level: z.enum(["a1", "a2", "b1", "b2", "c1", "c2"]),
        url: z.string().trim().min(10).max(300),
        title: z.string().trim().min(1).max(120),
        kind: z.enum(["video", "short"]),
        sortOrder: z.number().int().min(1).max(9999),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { canonicalVimeoUrl } = await import("@/lib/lessonVideoReport");
    const { canonicalReelUrl } = await import("@/lib/premiumVideos");
    const url =
      canonicalVimeoUrl(data.url) ?? (data.kind === "short" ? canonicalReelUrl(data.url) : null);
    if (!url) throw new Error("Link inválido para o tipo de conteúdo selecionado.");
    const { premiumVideoTable } = await import("@/lib/premiumVideos.server");
    const { error } = await (
      await premiumVideoTable()
    )
      .update({
        level: data.level,
        title: data.title.trim(),
        video_url: url,
        kind: data.kind,
        sort_order: data.sortOrder,
        updated_by: context.userId,
      })
      .eq("id", data.id);
    if (error) {
      throw new Error(
        "Não foi possível atualizar o vídeo. Confira se a migração 0105 foi aplicada.",
      );
    }
    return { ok: true };
  });

export const deletePremiumVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { premiumVideoTable } = await import("@/lib/premiumVideos.server");
    const { error } = await (await premiumVideoTable()).delete().eq("id", data.id);
    if (error) throw new Error("Não foi possível remover o vídeo.");
    return { ok: true };
  });

/**
 * Admin → Content → Summary videos: comments on the Premium extra videos
 * (migration 0103_premium_video_social), reported ones first, so the owner can
 * delete what does not belong. Until 0103 is applied the list says so.
 */
export const getVideoCommentsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { socialTables, missingSocialTables } = await import("@/lib/premiumVideoSocial.server");
    const tables = await socialTables();
    const [comments, reports] = await Promise.all([
      tables
        .comments()
        .select("id, video_id, user_id, author_name, body, created_at")
        .order("created_at", { ascending: false })
        .limit(300),
      tables.reports().select("comment_id, user_id").limit(5000),
    ]);
    if (comments.error || reports.error) {
      if (missingSocialTables(comments.error ?? reports.error))
        return { missingMigration: true, comments: [] };
      throw new Error("Não foi possível carregar os comentários.");
    }
    const reportsBy = new Map<string, number>();
    for (const row of reports.data ?? [])
      reportsBy.set(row.comment_id, (reportsBy.get(row.comment_id) ?? 0) + 1);
    const ids = [...new Set((comments.data ?? []).map((row) => row.video_id))];
    const titles = new Map<string, string>();
    if (ids.length) {
      const { premiumVideoTable } = await import("@/lib/premiumVideos.server");
      const videos = await (
        await premiumVideoTable()
      ).select("id, level, title, video_url, created_at");
      for (const video of videos.data ?? [])
        titles.set(video.id, `${video.level.toUpperCase()} · ${video.title}`);
    }
    const list = (comments.data ?? []).map((row) => ({
      id: row.id,
      author: row.author_name,
      body: row.body,
      createdAt: row.created_at,
      video: titles.get(row.video_id) ?? "",
      reports: reportsBy.get(row.id) ?? 0,
    }));
    list.sort((a, b) => b.reports - a.reports || b.createdAt.localeCompare(a.createdAt));
    return { missingMigration: false, comments: list };
  });

export const deleteVideoCommentAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { socialTables } = await import("@/lib/premiumVideoSocial.server");
    const { error } = await (await socialTables()).comments().delete().eq("id", data.id);
    if (error) throw new Error("Não foi possível remover o comentário.");
    return { ok: true };
  });

/** Admin → Retenção "Uso dos recursos": students and uses per feature, 7 and 30 days. */
export const getFeatureUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadFeatureUsage } = await import("@/lib/productMetrics.server");
    return { rows: await loadFeatureUsage(supabaseAdmin) };
  });

/** The owner keeps a reported comment: its reports are cleared and it shows again. */
export const keepVideoCommentAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { socialTables } = await import("@/lib/premiumVideoSocial.server");
    const { error } = await (await socialTables()).reports().delete().eq("comment_id", data.id);
    if (error) throw new Error("Não foi possível manter o comentário.");
    return { ok: true };
  });

/**
 * Admin → Conteúdo → "Áudios das lições" (owner request, 2026-10-31: the first
 * student of a lesson waited for its dialogue to be written): the level's
 * lessons whose audio tab students see (core lessons; Review I, Review II and
 * the review Test show none) and whether each dialogue is already written.
 */
async function levelPodcastLessons(level: string) {
  const { getCurriculum } = await import("@/lib/curriculum");
  return getCurriculum(level).filter(
    (lesson) => !lesson.isReviewTest && lesson.reviewUnits.length === 0,
  );
}

const podcastLevel = z.object({ level: z.enum(["a1", "a2", "b1", "b2", "c1", "c2"]) });

export const getLevelPodcastStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => podcastLevel.parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { lessonPodcastReady } = await import("@/lib/lessonPodcast.server");
    const lessons = await levelPodcastLessons(data.level);
    const ready = await Promise.all(lessons.map((lesson) => lessonPodcastReady(lesson)));
    return {
      total: lessons.length,
      ready: ready.filter(Boolean).length,
      missing: lessons
        .filter((_, index) => !ready[index])
        .map((lesson) => `U${lesson.unit}·L${lesson.position} ${lesson.title}`),
    };
  });

/**
 * Writes the next dialogues still missing in the level, at most two per call
 * (each takes the AI some seconds); the page calls again until none is left.
 * An AI refusal (daily limit, busy provider) stops the run with its message.
 */
export const prepareLevelPodcasts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => podcastLevel.parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { ensureLessonPodcast, lessonPodcastReady } = await import("@/lib/lessonPodcast.server");
    const lessons = await levelPodcastLessons(data.level);
    let generated = 0;
    const failed: string[] = [];
    for (const lesson of lessons) {
      if (generated + failed.length >= 2) break;
      if (await lessonPodcastReady(lesson)) continue;
      try {
        await ensureLessonPodcast(lesson, context.userId, true);
        generated += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : "erro";
        failed.push(`U${lesson.unit}·L${lesson.position} ${lesson.title}: ${message}`);
        // A refusal of the AI usage (limit, busy) would refuse the next ones too.
        if (/limit|busy|too quickly|one at a time|already running/i.test(message)) break;
      }
    }
    const ready = await Promise.all(lessons.map((lesson) => lessonPodcastReady(lesson)));
    const readyCount = ready.filter(Boolean).length;
    return {
      total: lessons.length,
      ready: readyCount,
      generated,
      failed,
      done: readyCount === lessons.length,
    };
  });

type PremiumShortCaptionRow = {
  language: "en" | "pt";
  vtt_content: string;
  font_size: number;
  text_color: string;
  background_color: string;
  background_opacity: number;
  updated_at: string;
};
type PremiumShortCaptionTable = {
  select: (columns: string) => {
    eq: (
      column: string,
      value: string,
    ) => Promise<{
      data: PremiumShortCaptionRow[] | null;
      error: { message: string } | null;
    }>;
  };
  upsert: (
    values: Record<string, unknown>,
    options: { onConflict: string },
  ) => Promise<{ error: { message: string } | null }>;
  delete: () => {
    eq: (
      column: string,
      value: string,
    ) => {
      eq: (column: string, value: string) => Promise<{ error: { message: string } | null }>;
    };
  };
};
type PremiumShortCaptionClient = {
  from: (table: string) => PremiumShortCaptionTable;
};

/** Admin-managed WebVTT tracks attached to an individual Short. */
export const getPremiumShortCaptionsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ videoId: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = (supabaseAdmin as unknown as PremiumShortCaptionClient).from(
      "premium_video_captions",
    );
    const { data: rows, error } = await table
      .select(
        "language, vtt_content, font_size, text_color, background_color, background_opacity, updated_at",
      )
      .eq("video_id", data.videoId);
    if (error) {
      if (/does not exist|relation .* not found/i.test(error.message)) {
        return {
          missingMigration: true,
          captions: [] as PremiumShortCaptionRow[],
          fontSize: 20,
          textColor: "#FFFFFF",
          backgroundColor: "#000000",
          backgroundOpacity: 100,
        };
      }
      throw new Error("Não foi possível carregar as legendas do Short.");
    }
    return {
      missingMigration: false,
      captions: rows ?? [],
      fontSize: rows?.[0]?.font_size ?? 20,
      textColor: rows?.[0]?.text_color ?? "#FFFFFF",
      backgroundColor: rows?.[0]?.background_color ?? "#000000",
      backgroundOpacity: rows?.[0]?.background_opacity ?? 100,
    };
  });

export const savePremiumShortCaption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        videoId: z.string().uuid(),
        language: z.enum(["en", "pt"]),
        content: z.string().min(20).max(500_000),
        fontSize: z.union([z.literal(16), z.literal(20), z.literal(24)]).default(20),
        textColor: z
          .string()
          .regex(/^#[0-9A-Fa-f]{6}$/)
          .default("#FFFFFF"),
        backgroundColor: z
          .string()
          .regex(/^#[0-9A-Fa-f]{6}$/)
          .default("#000000"),
        backgroundOpacity: z.number().int().min(0).max(100).default(100),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    if (
      !/^WEBVTT(?:\s|$)/.test(data.content) ||
      !/(?:^|\n)(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3}\s+-->\s+(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3}/m.test(
        data.content,
      )
    ) {
      throw new Error("O conteúdo precisa ser WebVTT válido, com marcações de tempo.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = (supabaseAdmin as unknown as PremiumShortCaptionClient).from(
      "premium_video_captions",
    );
    const { error } = await table.upsert(
      {
        video_id: data.videoId,
        language: data.language,
        vtt_content: data.content,
        font_size: data.fontSize,
        text_color: data.textColor.toUpperCase(),
        background_color: data.backgroundColor.toUpperCase(),
        background_opacity: data.backgroundOpacity,
        updated_at: new Date().toISOString(),
        updated_by: context.userId,
      },
      { onConflict: "video_id,language" },
    );
    if (error) {
      throw new Error(
        "Não foi possível salvar. Verifique se a migração 20261107180000 foi aplicada.",
      );
    }
    return { ok: true };
  });

export const deletePremiumShortCaption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ videoId: z.string().uuid(), language: z.enum(["en", "pt"]) }).parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = (supabaseAdmin as unknown as PremiumShortCaptionClient).from(
      "premium_video_captions",
    );
    const { error } = await table
      .delete()
      .eq("video_id", data.videoId)
      .eq("language", data.language);
    if (error) throw new Error("Não foi possível remover a legenda.");
    return { ok: true };
  });

type LessonVideoCaptionAdminTable = {
  upsert: (
    values: {
      curriculum_key: string;
      language: "en" | "pt";
      vtt_content: string;
      updated_at: string;
      updated_by: string;
    },
    options: { onConflict: string },
  ) => Promise<{ error: { message: string } | null }>;
  delete: () => {
    eq: (
      column: string,
      value: string,
    ) => {
      eq: (column: string, value: string) => Promise<{ error: { message: string } | null }>;
    };
  };
  select: (columns: string) => {
    eq: (
      column: string,
      value: string,
    ) => Promise<{
      data: { language: string; updated_at: string }[] | null;
      error: { message: string } | null;
    }>;
  };
};
type LessonVideoCaptionAdminClient = {
  from: (table: string) => LessonVideoCaptionAdminTable;
};

/** Admin-managed WebVTT tracks for the custom A1–B1 lesson caption player. */
export const saveLessonVideoCaption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        key: z.string().min(3).max(40),
        language: z.enum(["en", "pt"]),
        content: z.string().min(20).max(500_000),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    if (!/^WEBVTT(?:\s|$)/.test(data.content)) {
      throw new Error("O arquivo precisa estar no formato WebVTT (.vtt).");
    }
    const hasTimestamp =
      /(?:^|\n)(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3}\s+-->\s+(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3}/m.test(
        data.content,
      );
    if (!hasTimestamp) {
      throw new Error("O arquivo VTT não contém marcações de tempo válidas.");
    }
    const { findCurriculumLesson } = await import("@/lib/curriculum");
    if (!findCurriculumLesson(data.key)) throw new Error("Unknown lesson");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = (supabaseAdmin as unknown as LessonVideoCaptionAdminClient).from(
      "lesson_video_captions",
    );
    const { error } = await table.upsert(
      {
        curriculum_key: data.key,
        language: data.language,
        vtt_content: data.content,
        updated_at: new Date().toISOString(),
        updated_by: context.userId,
      },
      { onConflict: "curriculum_key,language" },
    );
    if (error) {
      throw new Error(
        "Não foi possível salvar a legenda. Verifique se a migração 20261107170000 foi aplicada.",
      );
    }
    return { ok: true };
  });

export const deleteLessonVideoCaption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ key: z.string().min(3).max(40), language: z.enum(["en", "pt"]) }).parse(data),
  )
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = (supabaseAdmin as unknown as LessonVideoCaptionAdminClient).from(
      "lesson_video_captions",
    );
    const { error } = await table
      .delete()
      .eq("curriculum_key", data.key)
      .eq("language", data.language);
    if (error) throw new Error("Não foi possível remover a legenda.");
    return { ok: true };
  });

export const getLessonVideoCaptionAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ key: z.string().min(3).max(40) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) {
      throw new Error("Forbidden");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = (supabaseAdmin as unknown as LessonVideoCaptionAdminClient).from(
      "lesson_video_captions",
    );
    const { data: rows, error } = await table
      .select("language, updated_at")
      .eq("curriculum_key", data.key);
    if (error) return { missingMigration: true, languages: [] as string[] };
    return {
      missingMigration: false,
      languages: (rows ?? []).map((row) => row.language),
    };
  });

/** Admin-only cost breakdown by the operation recorded on each AI usage event. */
export const getAiCostByActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ days: z.number().int().min(1).max(90) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - data.days * 86_400_000).toISOString();
    const { data: rows, error } = await supabaseAdmin
      .from("ai_usage_events")
      .select("operation, model, input_tokens, output_tokens, estimated_cost")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) throw error;
    const groups = new Map<string, BenchmarkUsageRow[]>();
    for (const row of (rows ?? []) as unknown as BenchmarkUsageRow[]) {
      groups.set(row.operation, [...(groups.get(row.operation) ?? []), row]);
    }
    const activities = [...groups.entries()]
      .map(([operation, activityRows]) => {
        const costs = activityRows.map(rowCost).filter((value): value is number => value !== null);
        const costUsd = costs.reduce((sum, value) => sum + value, 0);
        return {
          operation,
          label: OPERATION_FACTS[operation]?.label ?? operation,
          calls: activityRows.length,
          measuredCalls: costs.length,
          costUsd: costs.length ? costUsd : null,
          averageCostUsd: costs.length ? costUsd / costs.length : null,
        };
      })
      .sort((a, b) => (b.costUsd ?? -1) - (a.costUsd ?? -1));
    const totalUsd = activities.reduce((sum, row) => sum + (row.costUsd ?? 0), 0);
    const measuredCalls = activities.reduce((sum, row) => sum + row.measuredCalls, 0);
    return {
      days: data.days,
      calls: (rows ?? []).length,
      measuredCalls,
      truncated: (rows ?? []).length >= 10000,
      totalUsd: measuredCalls ? totalUsd : null,
      activities: activities.map((row) => ({
        ...row,
        sharePercent: totalUsd > 0 && row.costUsd !== null ? (row.costUsd / totalUsd) * 100 : null,
      })),
    };
  });

/** Admin-only AI cost per student, using the existing usage events and plan authority. */
export const getAiCostByStudent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ days: z.number().int().min(1).max(90) }).parse(data))
  .handler(async ({ context, data }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - data.days * 86_400_000).toISOString();
    const { data: events, error } = await supabaseAdmin
      .from("ai_usage_events")
      .select("user_id, operation, model, input_tokens, output_tokens, estimated_cost")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) throw error;

    const userIds = [...new Set((events ?? []).map((row) => row.user_id))];
    if (!userIds.length) {
      return {
        days: data.days,
        students: [],
        totalUsd: null,
        calls: 0,
        measuredCalls: 0,
        truncated: false,
      };
    }

    const [
      { data: profiles, error: profilesError },
      { data: entitlements, error: entitlementsError },
    ] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, name, email, plan, plan_expires_at")
        .in("id", userIds),
      supabaseAdmin
        .from("entitlements")
        .select("user_id, expires_at, revoked_at")
        .in("user_id", userIds)
        .eq("plan", "premium"),
    ]);
    if (profilesError) throw profilesError;
    if (entitlementsError) throw entitlementsError;

    const now = new Date();
    const premiumIds = new Set<string>();
    for (const row of entitlements ?? []) {
      if (row.revoked_at || (row.expires_at && new Date(row.expires_at) <= now)) continue;
      premiumIds.add(row.user_id);
    }
    for (const row of profiles ?? []) {
      if (row.plan === "premium" && (!row.plan_expires_at || new Date(row.plan_expires_at) > now)) {
        premiumIds.add(row.id);
      }
    }

    const profileById = new Map((profiles ?? []).map((row) => [row.id, row]));
    const groups = new Map<
      string,
      {
        calls: number;
        measuredCalls: number;
        costUsd: number;
        operations: Map<string, { calls: number; measuredCalls: number; costUsd: number }>;
      }
    >();
    for (const event of events ?? []) {
      let group = groups.get(event.user_id);
      if (!group) {
        group = { calls: 0, measuredCalls: 0, costUsd: 0, operations: new Map() };
        groups.set(event.user_id, group);
      }
      group.calls++;
      const cost = rowCost(event as unknown as BenchmarkUsageRow);
      let operation = group.operations.get(event.operation);
      if (!operation) {
        operation = { calls: 0, measuredCalls: 0, costUsd: 0 };
        group.operations.set(event.operation, operation);
      }
      operation.calls++;
      if (cost !== null) {
        group.measuredCalls++;
        group.costUsd += cost;
        operation.measuredCalls++;
        operation.costUsd += cost;
      }
    }

    const students = [...groups.entries()]
      .map(([userId, group]) => {
        const profile = profileById.get(userId);
        return {
          userId,
          name: profile?.name || "—",
          email: profile?.email || "—",
          plan: premiumIds.has(userId) ? ("premium" as const) : ("free" as const),
          calls: group.calls,
          measuredCalls: group.measuredCalls,
          costUsd: group.measuredCalls ? group.costUsd : null,
          averageCostUsd: group.measuredCalls ? group.costUsd / group.measuredCalls : null,
          operations: [...group.operations.entries()]
            .map(([operation, values]) => ({
              operation,
              label: OPERATION_FACTS[operation]?.label ?? operation,
              ...values,
              costUsd: values.measuredCalls ? values.costUsd : null,
            }))
            .sort((a, b) => (b.costUsd ?? -1) - (a.costUsd ?? -1)),
        };
      })
      .sort((a, b) => (b.costUsd ?? -1) - (a.costUsd ?? -1));

    const measuredCalls = students.reduce((sum, row) => sum + row.measuredCalls, 0);
    return {
      days: data.days,
      students,
      calls: (events ?? []).length,
      measuredCalls,
      totalUsd: measuredCalls ? students.reduce((sum, row) => sum + (row.costUsd ?? 0), 0) : null,
      truncated: (events ?? []).length >= 10000,
    };
  });

/** Admin-only recipient lookup for transactional email campaigns. */
export const listEmailCampaignRecipients = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id, name, email, created_at, plan")
      .not("email", "is", null)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    const userIds = (data ?? []).map((row) => row.id);
    const { data: deliveries, error: deliveryError } = userIds.length
      ? await supabaseAdmin
          .from("email_campaign_deliveries")
          .select("user_id, campaign, status, sent_at, updated_at, last_error")
          .in("user_id", userIds)
      : { data: [], error: null };
    if (deliveryError) throw deliveryError;
    const deliveryByKey = new Map(
      (deliveries ?? []).map((delivery) => [`${delivery.user_id}:${delivery.campaign}`, delivery]),
    );
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name || "Student",
      email: row.email || "",
      plan: row.plan === "premium" ? ("premium" as const) : ("free" as const),
      welcomeStatus: deliveryByKey.get(`${row.id}:welcome`) ?? null,
      premiumStatus: deliveryByKey.get(`${row.id}:premium-benefits`) ?? null,
    }));
  });

/** Admin-triggered, one-recipient send; recipients are always resolved server-side. */
export const sendAdminStudentEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        campaign: z.enum(["welcome", "premium-benefits"]),
        lang: z.enum(["pt", "en"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin
      .from("profiles")
      .select("name, email, plan")
      .eq("id", data.userId)
      .maybeSingle();
    if (error) throw error;
    if (!profile) throw new Error("Student not found.");
    if (data.campaign === "premium-benefits" && profile.plan === "premium") {
      throw new Error("Premium campaigns can only be sent to Free students.");
    }
    const recipient = profile.email?.trim();
    if (!recipient) throw new Error("This student has no email address.");
    const { data: previousDelivery, error: deliveryLookupError } = await supabaseAdmin
      .from("email_campaign_deliveries")
      .select("status")
      .eq("user_id", data.userId)
      .eq("campaign", data.campaign)
      .maybeSingle();
    if (deliveryLookupError) throw deliveryLookupError;
    assertCampaignDeliveryCanStart(previousDelivery?.status ?? null);

    const idempotencyKey = `admin-${data.campaign}:${data.userId}:${crypto.randomUUID()}`;
    const pendingDelivery = {
      user_id: data.userId,
      campaign: data.campaign,
      status: "pending",
      recipient_email: recipient,
      idempotency_key: idempotencyKey,
      last_error: null,
      updated_at: new Date().toISOString(),
    };
    if (previousDelivery) {
      // Compare-and-set: only one concurrent retry can claim a failed/suppressed row.
      const { data: claimed, error: claimError } = await supabaseAdmin
        .from("email_campaign_deliveries")
        .update(pendingDelivery)
        .eq("user_id", data.userId)
        .eq("campaign", data.campaign)
        .eq("status", previousDelivery.status)
        .select("user_id")
        .maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) throw new Error("This campaign is already being processed for this student.");
    } else {
      // The unique (user_id, campaign) constraint arbitrates simultaneous first sends.
      const { error: insertError } = await supabaseAdmin
        .from("email_campaign_deliveries")
        .insert(pendingDelivery);
      if (insertError) {
        if (insertError.code === "23505") {
          throw new Error("This campaign is already being processed for this student.");
        }
        throw insertError;
      }
    }
    try {
      const templateData = { lang: data.lang, studentName: profile.name?.trim() || "" };
      const result =
        data.campaign === "premium-benefits"
          ? await (
              await import("@/lib/email-templates/send-marketing-email")
            ).sendMarketingEmail("premium-benefits", recipient, { templateData, idempotencyKey })
          : await (
              await import("@/lib/email-templates/send-email")
            ).sendTemplateEmail("welcome", recipient, { templateData, idempotencyKey });
      const status = result.sent ? "sent" : "suppressed";
      const { error: updateError } = await supabaseAdmin
        .from("email_campaign_deliveries")
        .update({
          status,
          sent_at: result.sent ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
          last_error: result.sent ? null : "Recipient suppressed by email provider",
        })
        .eq("user_id", data.userId)
        .eq("campaign", data.campaign);
      if (updateError) throw updateError;
      return { ...result, status };
    } catch (sendError) {
      await supabaseAdmin
        .from("email_campaign_deliveries")
        .update({
          status: "failed",
          last_error:
            sendError instanceof Error ? sendError.message.slice(0, 500) : "Unknown email error",
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", data.userId)
        .eq("campaign", data.campaign);
      throw sendError;
    }
  });

/** Read-only delivery history for student retention / inactivity reminders. */
export const listRetentionEmailDeliveries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await hasAdminRole(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("reactivation_email_deliveries")
      .select(
        "id, user_id, milestone_days, status, recipient_email, scheduled_at, sent_at, delivered_at, opened_at, clicked_at, last_error, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    const userIds = [...new Set((rows ?? []).map((row) => row.user_id))];
    const { data: profiles, error: profilesError } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id, name").in("id", userIds)
      : { data: [], error: null };
    if (profilesError) throw profilesError;
    const names = new Map(
      (profiles ?? []).map((profile) => [profile.id, profile.name ?? "Student"]),
    );
    const deliveries = (rows ?? []).map((row) => ({
      ...row,
      student_name: names.get(row.user_id) ?? "Student",
    }));
    const counts = deliveries.reduce(
      (acc, row) => {
        acc["total"] = (acc["total"] ?? 0) + 1;
        acc[row.status] = (acc[row.status] ?? 0) + 1;
        return acc;
      },
      { total: 0 } as Record<string, number>,
    );
    return { deliveries, counts };
  });
