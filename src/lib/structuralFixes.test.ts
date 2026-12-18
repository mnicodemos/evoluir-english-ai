import { describe, expect, it } from "vitest";

import { rolePlayOpener, rolePlays } from "@/components/coach/coachScenarios";
import { resolveIsPremium } from "@/lib/billing/subscriptionView";

describe("structural fixes (owner test, 2026-12-18 afternoon)", () => {
  it("beginner opener differs from B1-B2 opener", () => {
    const meeting = rolePlays.find((p) => p.id === "team-meeting")!;
    expect(rolePlayOpener(meeting, "a1")).not.toBe(rolePlayOpener(meeting, "b2"));
  });

  it("entitlements decide the plan over the profile row", () => {
    const profile = { plan: "premium", plan_expires_at: null };
    expect(resolveIsPremium(profile, { subscriptions: [], entitlements: [] })).toBe(false);
    expect(resolveIsPremium(profile, null)).toBe(true);
  });
});
