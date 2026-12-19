import { describe, expect, it } from "vitest";

import { planLimitsFromRows } from "./planLimits";

describe("plan limits shown on the Premium page", () => {
  const rows = [
    { operation: "teacher", daily_limit: 60, premium_daily_limit: 300 },
    { operation: "talking", daily_limit: 80, premium_daily_limit: 400 },
    { operation: "writing_correction", daily_limit: 10, premium_daily_limit: 50 },
  ];

  it("reads the three limits the server enforces", () => {
    expect(planLimitsFromRows(rows)).toEqual({
      teacher: { free: 60, premium: 300 },
      talking: { free: 80, premium: 400 },
      writing: { free: 10, premium: 50 },
    });
  });

  it("shows the limits it can read when one is missing", () => {
    expect(planLimitsFromRows(rows.slice(0, 2))).toEqual({
      teacher: { free: 60, premium: 300 },
      talking: { free: 80, premium: 400 },
      writing: null,
    });
    const zeroed = planLimitsFromRows([...rows.slice(0, 2), { ...rows[2]!, daily_limit: 0 }]);
    expect(zeroed?.writing).toBeNull();
    expect(planLimitsFromRows([])).toBeNull();
  });
});
