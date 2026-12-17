import { describe, expect, it } from "vitest";

import {
  landingFunnel,
  landingFunnelBySource,
  landingSourceFromSearch,
  normalizeLandingSource,
} from "./landingStats";

describe("landingFunnel", () => {
  it("adds the daily counters and computes both rates", () => {
    const funnel = landingFunnel(
      [
        { day: "2026-10-09", event: "visit", count: 120 },
        { day: "2026-10-10", event: "visit", count: 80 },
        { day: "2026-10-09", event: "signup_click", count: 30 },
        { day: "2026-10-10", event: "signup_click", count: 10 },
      ],
      12,
      30,
    );
    expect(funnel).toEqual({
      days: 30,
      visits: 200,
      signupClicks: 40,
      signups: 12,
      clickRate: 20,
      signupRate: 30,
    });
  });

  it("has no rate without visits or clicks", () => {
    const funnel = landingFunnel([], 3, 7);
    expect(funnel.clickRate).toBeNull();
    expect(funnel.signupRate).toBeNull();
  });
});

describe("landing source (bio link measurement)", () => {
  it("reduces raw values to the allowlist", () => {
    expect(normalizeLandingSource("Instagram")).toBe("instagram");
    expect(normalizeLandingSource("ig")).toBe("instagram");
    expect(normalizeLandingSource("")).toBe("direct");
    expect(normalizeLandingSource(null)).toBe("direct");
    expect(normalizeLandingSource("some-campaign-xyz")).toBe("other");
  });

  it("reads utm_source, ref and src from the address", () => {
    expect(landingSourceFromSearch("?utm_source=instagram")).toBe("instagram");
    expect(landingSourceFromSearch("?ref=tiktok")).toBe("tiktok");
    expect(landingSourceFromSearch("?src=threads&utm_medium=bio")).toBe("threads");
    expect(landingSourceFromSearch("")).toBe("direct");
  });

  it("breaks visits and clicks down by source, most visits first", () => {
    const rows = [
      { day: "2026-12-17", event: "visit", count: 50, source: "instagram" },
      { day: "2026-12-17", event: "signup_click", count: 5, source: "instagram" },
      { day: "2026-12-17", event: "visit", count: 80, source: "direct" },
      { day: "2026-12-16", event: "visit", count: 10 },
      { day: "2026-12-17", event: "signup", count: 2, source: "instagram" },
    ];
    expect(landingFunnelBySource(rows)).toEqual([
      { source: "direct", visits: 90, signupClicks: 0, signups: 0, clickRate: 0, signupRate: null },
      {
        source: "instagram",
        visits: 50,
        signupClicks: 5,
        signups: 2,
        clickRate: 10,
        signupRate: 40,
      },
    ]);
  });
});
