import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { planLimitsFromRows, type PlanLimits } from "@/lib/planLimits";

/** The daily AI limits of the free and Premium plans, as the server enforces them. */
export const getPlanLimits = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ limits: PlanLimits | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("ai_limits")
      .select("operation, daily_limit, premium_daily_limit, enabled")
      .in("operation", ["teacher", "talking", "writing_correction"]);
    if (error) return { limits: null };
    return { limits: planLimitsFromRows(data ?? []) };
  });
