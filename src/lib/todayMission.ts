export type MissionStep = {
  key: "priority" | "review" | "track";
  label: string;
  /** One-word label for the phone header line, where space is tight. */
  shortLabel: string;
  detail: string;
  detailCount?: number;
  to: string;
  done: boolean;
  minutes: number;
};

export type TodayMissionInput = {
  priorityLabel: string | null;
  priorityTo: string | null;
  priorityDone: boolean;
  reviewDue: number;
  trackDone: boolean;
};

/** Today's mission: three numbered steps, one path. Pure, so it is testable. */
export function todayMission(input: TodayMissionInput): MissionStep[] {
  return [
    {
      key: "priority",
      label: input.priorityLabel ?? "Your next step",
      shortLabel: "Priority",
      detail: "EVO priority",
      to: input.priorityTo ?? "/dashboard",
      done: input.priorityDone,
      minutes: 5,
    },
    {
      key: "review",
      label: "Review due",
      shortLabel: "Review",
      detail: "Mistakes and cards",
      detailCount: input.reviewDue,
      to: "/mistakes",
      done: input.reviewDue === 0,
      minutes: 3,
    },
    {
      key: "track",
      label: "Continue your track",
      shortLabel: "Your track",
      detail: "Next lesson",
      to: "/learning",
      done: input.trackDone,
      minutes: 10,
    },
  ];
}

/** The single primary action: first step not done yet (null when all done). */
export function missionPrimaryStep(steps: MissionStep[]): MissionStep | null {
  return steps.find((step) => !step.done) ?? null;
}
