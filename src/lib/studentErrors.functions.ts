import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasPremium } from "@/lib/premium.server";
import { scrubErrorText } from "@/lib/serverErrors";
import { STUDENT_ERROR_AREAS, type StudentErrorRow } from "@/lib/studentErrors";

const reportSchema = z.object({
  area: z.enum(STUDENT_ERROR_AREAS),
  screen: z.string().min(1).max(80),
  action: z.string().min(1).max(80),
  cause: z.string().min(1).max(240),
  status: z.number().int().min(0).max(999).optional(),
  code: z.string().max(60).optional(),
});

/**
 * Stores one failure the student saw. The level and plan come from the
 * database, never from the browser. It never fails the screen that reports.
 */
export const reportStudentError = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => reportSchema.parse(data))
  .handler(async ({ data, context }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const [{ data: profile }, premium] = await Promise.all([
        supabaseAdmin.from("profiles").select("level").eq("id", context.userId).maybeSingle(),
        hasPremium(context.userId).catch(() => false),
      ]);
      const { error } = await supabaseAdmin.from("student_error_events").insert({
        user_id: context.userId,
        level: profile?.level ?? null,
        plan: premium ? "premium" : "free",
        area: data.area,
        screen: data.screen,
        action: scrubErrorText(data.action),
        cause: scrubErrorText(data.cause),
        status: data.status ?? null,
        code: data.code ?? null,
      });
      return { ok: !error };
    } catch {
      return { ok: false };
    }
  });

/** The last 14 days of student failures, newest first (Admin only). */
export const getStudentErrors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ rows: StudentErrorRow[] }> => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabaseAdmin
      .from("student_error_events")
      .select("created_at, user_id, level, plan, area, screen, action, cause, status, code")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error("Could not load the student errors.");

    const ids = [...new Set((data ?? []).map((row) => row.user_id))];
    const names = new Map<string, string>();
    for (let index = 0; index < ids.length; index += 200) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, name, email")
        .in("id", ids.slice(index, index + 200));
      for (const profile of profiles ?? []) {
        names.set(profile.id, profile.name || profile.email || "—");
      }
    }
    return {
      rows: (data ?? []).map((row) => ({
        createdAt: row.created_at,
        userId: row.user_id,
        student: names.get(row.user_id) ?? "—",
        level: row.level,
        plan: row.plan,
        area: row.area,
        screen: row.screen,
        action: row.action,
        cause: row.cause,
        status: row.status,
        code: row.code,
      })),
    };
  });

/** Old records are not needed: the Admin button clears those older than 30 days. */
export const clearOldStudentErrors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const before = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { error } = await supabaseAdmin
      .from("student_error_events")
      .delete()
      .lt("created_at", before);
    if (error) throw new Error("Could not clear the old records.");
    return { ok: true };
  });
