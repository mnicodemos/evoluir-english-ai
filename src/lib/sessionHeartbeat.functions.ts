// Records the signed-in student's session heartbeat (Admin "Time in last
// login"). Writes go through the service role only: the table is closed to
// anon/authenticated (migration 0127), and the user id always comes from the
// verified session, never from the client payload.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { nextSessionHeartbeat, type SessionHeartbeatRow } from "@/lib/sessionHeartbeat";

export const recordSessionHeartbeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ sessionId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The table is not in the generated DB types yet (migration 0127).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = (supabaseAdmin as any).from("user_session_heartbeats");
    const { data: existing, error: readError } = await table
      .select("session_id, started_at, last_seen_at, accumulated_seconds")
      .eq("user_id", context.userId)
      .maybeSingle();
    // Before migration 0127 is applied the heartbeat is a no-op, never an
    // error in the student's face.
    if (readError) return { ok: false as const };
    const next = nextSessionHeartbeat(
      (existing ?? null) as SessionHeartbeatRow | null,
      context.userId,
      data.sessionId,
      new Date(),
    );
    const { error } = await table.upsert(next, { onConflict: "user_id" });
    return { ok: !error };
  });
