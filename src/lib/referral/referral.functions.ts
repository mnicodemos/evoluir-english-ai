import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  decideAttribution,
  makeCode,
  normalizeCode,
  referralSummary,
  type ReferralStatus,
} from "./rules";

function maskName(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Aluno";
  return parts[1] ? `${parts[0]} ${parts[1][0]}.` : (parts[0] ?? "Aluno");
}

/** The student's own code (created on first visit), counters and history. */
export const getMyReferral = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let { data: row } = await supabaseAdmin
      .from("referral_codes")
      .select("code")
      .eq("user_id", context.userId)
      .maybeSingle();
    for (let i = 0; !row && i < 5; i++) {
      const { data, error } = await supabaseAdmin
        .from("referral_codes")
        .insert({ user_id: context.userId, code: makeCode() })
        .select("code")
        .maybeSingle();
      if (!error) row = data;
      else
        ({ data: row } = await supabaseAdmin
          .from("referral_codes")
          .select("code")
          .eq("user_id", context.userId)
          .maybeSingle());
    }
    const { data: refs } = await context.supabase
      .from("referrals")
      .select(
        "id, referred_id, status, created_at, converted_at, reward_amount_cents, reward_plan, used_at",
      )
      .eq("referrer_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(200);
    const ids = (refs ?? []).map((r) => r.referred_id);
    const { data: profiles } = ids.length
      ? await supabaseAdmin.from("profiles").select("id, name").in("id", ids)
      : { data: [] as { id: string; name: string }[] };
    const names = new Map((profiles ?? []).map((p) => [p.id, p.name]));
    const rows = (refs ?? []).map((r) => ({
      id: r.id,
      name: maskName(names.get(r.referred_id)),
      status: r.status as ReferralStatus,
      createdAt: r.created_at,
      convertedAt: r.converted_at,
      amountCents: r.reward_amount_cents,
      usedAt: r.used_at,
    }));
    return { code: row?.code ?? null, summary: referralSummary(rows), history: rows };
  });

/** Records the first valid referral of a brand-new account. All checks are server-side. */
export const claimReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ code: z.string().max(20), clickedAt: z.number().int().positive() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const code = normalizeCode(data.code);
    if (!code) return { ok: false as const, reason: "unknown_code" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: owner }, { data: existing }, { data: user }] = await Promise.all([
      supabaseAdmin.from("referral_codes").select("user_id").eq("code", code).maybeSingle(),
      supabaseAdmin.from("referrals").select("id").eq("referred_id", context.userId).maybeSingle(),
      supabaseAdmin.auth.admin.getUserById(context.userId),
    ]);
    const createdAt = Date.parse(user.user?.created_at ?? "");
    const decision = decideAttribution({
      referrerId: owner?.user_id ?? null,
      referredId: context.userId,
      clickedAt: data.clickedAt,
      accountCreatedAt: Number.isFinite(createdAt) ? createdAt : 0,
      now: Date.now(),
      alreadyAttributed: Boolean(existing),
    });
    if (!decision.ok) return decision;
    const { error } = await supabaseAdmin.from("referrals").insert({
      referrer_id: owner!.user_id,
      referred_id: context.userId,
      code,
      clicked_at: new Date(data.clickedAt).toISOString(),
    });
    // unique(referred_id) keeps the first referral if two claims race
    return error ? { ok: false as const, reason: "already" } : { ok: true as const };
  });

/** Admin overview of the programme. */
export const getReferralReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("referrals")
      .select(
        "id, referrer_id, referred_id, status, created_at, converted_at, reward_amount_cents, reward_plan, used_at, note",
      )
      .order("created_at", { ascending: false })
      .limit(500);
    const rows = data ?? [];
    const ids = [...new Set(rows.flatMap((r) => [r.referrer_id, r.referred_id]))];
    const { data: profiles } = ids.length
      ? await supabaseAdmin.from("profiles").select("id, name").in("id", ids)
      : { data: [] };
    const names = new Map((profiles ?? []).map((p) => [p.id, p.name ?? "—"]));
    const summary = referralSummary(rows.map((r) => ({ status: r.status as ReferralStatus })));
    const sum = (s: string[]) =>
      rows
        .filter((r) => s.includes(r.status))
        .reduce((a, r) => a + (r.reward_amount_cents ?? 0), 0);
    return {
      summary,
      conversionRate: summary.total ? summary.converted / summary.total : 0,
      grantedCents: sum(["reward_available", "reward_used", "reversal_review"]),
      usedCents: sum(["reward_used"]),
      suspicious: rows
        .filter((r) => r.status === "suspicious" || r.status === "reversal_review")
        .length,
      history: rows.map((r) => ({
        id: r.id,
        referrer: names.get(r.referrer_id) ?? "—",
        referred: names.get(r.referred_id) ?? "—",
        status: r.status,
        createdAt: r.created_at,
        amountCents: r.reward_amount_cents,
        plan: r.reward_plan,
        note: r.note,
      })),
    };
  });
