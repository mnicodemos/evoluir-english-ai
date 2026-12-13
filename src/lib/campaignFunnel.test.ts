import { describe, expect, it } from "vitest";

import { campaignFunnel, funnelShare, type FunnelInput } from "./campaignFunnel";

const today = "2026-12-20";
const input: FunnelInput = {
  students: [
    { id: "a", joined: "2026-12-14", level: "a1", planInterval: "monthly" },
    { id: "b", joined: "2026-12-15", level: "A1", planInterval: null },
    { id: "c", joined: "2026-12-20", level: "b2", planInterval: null },
    { id: "old", joined: "2026-12-01", level: "c1", planInterval: "yearly" },
    { id: "none", joined: "2026-12-16", level: null, planInterval: null },
  ],
  firstLesson: new Set(["a", "c", "old"]),
  activeDays: new Map([
    ["a", new Set(["2026-12-14", "2026-12-15"])],
    ["b", new Set(["2026-12-15", "2026-12-17"])],
  ]),
  checkoutClicks: new Map<string, string | null>([
    ["a", "monthly"],
    ["b", "yearly"],
  ]),
  subscribed: new Map<string, "trial" | "paid">([
    ["a", "trial"],
    ["old", "paid"],
  ]),
};

describe("campaignFunnel", () => {
  const week = campaignFunnel(input, today, 7);

  it("counts only the students who signed up in the period", () => {
    expect(week.total.signups).toBe(4);
    expect(campaignFunnel(input, today, 30).total.signups).toBe(5);
  });

  it("measures first lesson, next-day return, checkout clicks and subscriptions", () => {
    expect(week.total).toMatchObject({
      firstLesson: 2,
      // "c" signed up today: the next day cannot be measured yet.
      d1Eligible: 3,
      d1Returned: 1,
      checkoutClicks: 2,
      trials: 1,
      paid: 0,
    });
  });

  it("groups by level whatever the letter case, and keeps students without a level apart", () => {
    const a1 = week.byLevel.find((row) => row.key === "a1");
    expect(a1).toMatchObject({ signups: 2, firstLesson: 1, d1Returned: 1, trials: 1 });
    expect(week.byLevel.find((row) => row.key === "—")?.signups).toBe(1);
    expect(week.byLevel.find((row) => row.key === "c2")?.signups).toBe(0);
  });

  it("groups by the plan subscribed to, else the plan tapped at the checkout", () => {
    expect(week.byPlan.find((row) => row.key === "monthly")).toMatchObject({
      checkoutClicks: 1,
      trials: 1,
    });
    expect(week.byPlan.find((row) => row.key === "yearly")).toMatchObject({
      checkoutClicks: 1,
      trials: 0,
      paid: 0,
    });
  });
});

describe("funnelShare", () => {
  it("shows the share of the base, or the bare count without one", () => {
    expect(funnelShare(3, 5)).toBe("3 (60%)");
    expect(funnelShare(0, 0)).toBe("0");
  });
});
