import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * The signed-in student's journey of the day, or null outside one: the launch
 * campaign's free Premium days, else the first subscription's free trial
 * (trialJourney.ts). In-app only; the pushes read the campaign on their own.
 */
export const loadCampaignJourney = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadJourneyStates } = await import("@/lib/premiumJourney.server");
    const states = await loadJourneyStates(supabaseAdmin, [context.userId]);
    const campaign = states.get(context.userId);
    if (campaign) return { kind: "campaign" as const, ...campaign };
    const { loadTrialJourney } = await import("@/lib/trialJourney.server");
    try {
      const trial = await loadTrialJourney(supabaseAdmin, context.userId);
      return trial ? { kind: "trial" as const, ...trial } : null;
    } catch (error) {
      console.error(
        "Trial journey could not be read: " + (error instanceof Error ? error.message : "unknown"),
      );
      return null;
    }
  });
