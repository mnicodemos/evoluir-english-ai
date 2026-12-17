// Public home funnel (migration 0054): anonymous daily counters only. No
// cookie, no user id; a visit is counted once per browser session. Since
// migration 0128 each counter also carries the visit source (utm_source /
// ref / src, e.g. the Instagram bio link), reduced to a fixed allowlist so
// the owner can see which channel brings visits and "Começar" clicks.

import { supabase } from "@/integrations/supabase/client";

export type LandingEvent = "visit" | "signup_click" | "signup";

const VISIT_KEY = "evoluir-landing-visit";
const SIGNUP_KEY = "evoluir-landing-signup";
const SOURCE_KEY = "evoluir-landing-source";

/** The only sources ever stored; anything else becomes "other". */
export const LANDING_SOURCES = [
  "direct",
  "instagram",
  "threads",
  "tiktok",
  "youtube",
  "facebook",
  "whatsapp",
  "linkedin",
  "google",
  "x",
  "email",
  "other",
] as const;

export type LandingSource = (typeof LANDING_SOURCES)[number];

const SOURCE_ALIASES: Record<string, LandingSource> = {
  ig: "instagram",
  insta: "instagram",
  "instagram.com": "instagram",
  "l.instagram.com": "instagram",
  "threads.net": "threads",
  tt: "tiktok",
  yt: "youtube",
  fb: "facebook",
  wa: "whatsapp",
  twitter: "x",
  "x.com": "x",
};

/** Reduces a raw utm_source/ref value to the allowlist (never stored raw). */
export function normalizeLandingSource(raw: string | null | undefined): LandingSource {
  const value = (raw ?? "").trim().toLowerCase();
  if (!value) return "direct";
  if ((LANDING_SOURCES as readonly string[]).includes(value)) return value as LandingSource;
  return SOURCE_ALIASES[value] ?? "other";
}

/** Source named in a query string (?utm_source=instagram, ?ref=..., ?src=...). */
export function landingSourceFromSearch(search: string): LandingSource {
  const params = new URLSearchParams(search);
  return normalizeLandingSource(params.get("utm_source") ?? params.get("ref") ?? params.get("src"));
}

/**
 * The source of this browser session: the one in the address when the visit
 * started, remembered for the "Começar" click of the same session.
 */
function sessionLandingSource(): LandingSource {
  try {
    const fromAddress = landingSourceFromSearch(window.location.search);
    if (fromAddress !== "direct") {
      window.sessionStorage.setItem(SOURCE_KEY, fromAddress);
      return fromAddress;
    }
    return normalizeLandingSource(window.sessionStorage.getItem(SOURCE_KEY));
  } catch {
    return "direct";
  }
}

export function bumpLandingStat(event: LandingEvent) {
  // A visit and a completed signup count once per browser session, so a
  // remount or a double submit never inflates the funnel; the signup keeps
  // the session's source, closing bio link -> visit -> click -> signup.
  const onceKey = event === "visit" ? VISIT_KEY : event === "signup" ? SIGNUP_KEY : null;
  if (onceKey) {
    try {
      if (window.sessionStorage.getItem(onceKey) === "1") return;
      window.sessionStorage.setItem(onceKey, "1");
    } catch {
      // Storage blocked: still count the event.
    }
  }
  // Never blocks the page: a failed count is simply lost. Until migration
  // 0128 is applied the two-argument call fails and the old counter is used,
  // so no visit or click is lost in between.
  const source = sessionLandingSource();
  void supabase
    .rpc("bump_landing_stat", { p_event: event, p_source: source })
    .then(({ error }) =>
      error ? supabase.rpc("bump_landing_stat", { p_event: event }) : undefined,
    )
    .then(
      () => undefined,
      () => undefined,
    );
}

export type LandingStatRow = {
  day: string;
  event: string;
  count: number;
  /** Absent until migration 0128 is applied; read as "direct". */
  source?: string | null;
};

export type LandingSourceFunnel = {
  source: string;
  visits: number;
  signupClicks: number;
  signups: number;
  clickRate: number | null;
  /** Completed signups per "Começar" click (null with no clicks). */
  signupRate: number | null;
};

export type LandingFunnel = {
  days: number;
  visits: number;
  signupClicks: number;
  signups: number;
  /** Share of visits that clicked "Começar" (null with no visits). */
  clickRate: number | null;
  /** Signups per click (null with no clicks). */
  signupRate: number | null;
};

const rate = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

/** Totals for the window, from the daily counters and the signup count. */
export function landingFunnel(
  rows: readonly LandingStatRow[],
  signups: number,
  days: number,
): LandingFunnel {
  const sum = (event: string) =>
    rows.filter((row) => row.event === event).reduce((total, row) => total + row.count, 0);
  const visits = sum("visit");
  const signupClicks = sum("signup_click");
  return {
    days,
    visits,
    signupClicks,
    signups,
    clickRate: rate(signupClicks, visits),
    signupRate: rate(signups, signupClicks),
  };
}

/** Visits, "Começar" clicks and signups per source, most visits first. */
export function landingFunnelBySource(rows: readonly LandingStatRow[]): LandingSourceFunnel[] {
  const bySource = new Map<string, { visits: number; signupClicks: number; signups: number }>();
  for (const row of rows) {
    const source = normalizeLandingSource(row.source);
    const current = bySource.get(source) ?? { visits: 0, signupClicks: 0, signups: 0 };
    if (row.event === "visit") current.visits += row.count;
    if (row.event === "signup_click") current.signupClicks += row.count;
    if (row.event === "signup") current.signups += row.count;
    bySource.set(source, current);
  }
  return [...bySource.entries()]
    .map(([source, totals]) => ({
      source,
      ...totals,
      clickRate: rate(totals.signupClicks, totals.visits),
      signupRate: rate(totals.signups, totals.signupClicks),
    }))
    .sort((a, b) => b.visits - a.visits || b.signupClicks - a.signupClicks);
}
