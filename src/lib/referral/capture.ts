import { supabase } from "@/integrations/supabase/client";
import { claimReferral } from "./referral.functions";
import { normalizeCode, REFERRAL_STORAGE_KEY, REFERRAL_WINDOW_DAYS } from "./rules";

type Stored = { code: string; at: number };

function read(): Stored | null {
  try {
    const v = JSON.parse(localStorage.getItem(REFERRAL_STORAGE_KEY) ?? "null") as Stored | null;
    if (!v || Date.now() - v.at > REFERRAL_WINDOW_DAYS * 86_400_000) return null;
    return v;
  } catch {
    return null;
  }
}

/** Keeps the first ?ref= seen in the last 30 days; the server decides whether it counts. */
export function captureReferralFromUrl(): void {
  try {
    const code = normalizeCode(new URLSearchParams(window.location.search).get("ref"));
    if (code && !read())
      localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    /* storage blocked */
  }
}

let claiming = false;
export async function claimStoredReferral(): Promise<void> {
  const stored = read();
  if (!stored || claiming) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  claiming = true;
  try {
    await claimReferral({ data: { code: stored.code, clickedAt: stored.at } });
    localStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    /* try again on the next sign-in */
  } finally {
    claiming = false;
  }
}
