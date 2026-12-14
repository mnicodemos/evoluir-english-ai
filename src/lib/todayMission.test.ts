import { describe, expect, it } from "vitest";
import { missionPrimaryStep, todayMission } from "./todayMission";

describe("todayMission", () => {
  it("builds three steps and picks the first open one as the only primary", () => {
    const steps = todayMission({
      priorityLabel: "Practise listening",
      priorityTo: "/listening",
      priorityDone: true,
      reviewDue: 4,
      trackDone: false,
    });
    expect(steps.map((s) => s.key)).toEqual(["priority", "review", "track"]);
    expect(steps.map((s) => s.shortLabel)).toEqual(["Priority", "Review", "Your track"]);
    expect(missionPrimaryStep(steps)?.key).toBe("review");
  });

  it("has no primary when everything is done", () => {
    const steps = todayMission({
      priorityLabel: null,
      priorityTo: null,
      priorityDone: true,
      reviewDue: 0,
      trackDone: true,
    });
    expect(missionPrimaryStep(steps)).toBeNull();
  });
});
