// The first win (owner request, 2026-12-13): right after signing up, a new
// student sees four things in a row, each from real evidence and updated
// without a reload: their level, a first short lesson, a first conversation
// with EVO and the XP they earned. Pure rules; the banner reads the data.

export type FirstWinEvidence = {
  level: string | null;
  lessonsCompleted: number;
  conversations: number;
  weekXp: number;
};

export type FirstWinStep = {
  id: "level" | "lesson" | "evo";
  label: string;
  done: boolean;
  to: "/learning" | "/coach" | null;
};

/** Hours a new account keeps seeing the first win (unless it is completed and closed). */
export const FIRST_WIN_VISIBLE_HOURS = 72;

export function firstWinSteps(evidence: FirstWinEvidence): FirstWinStep[] {
  return [
    { id: "level", label: "Your level", done: !!evidence.level, to: null },
    {
      id: "lesson",
      label: "A short lesson",
      done: evidence.lessonsCompleted > 0,
      to: "/learning",
    },
    { id: "evo", label: "Talk to EVO", done: evidence.conversations > 0, to: "/coach" },
  ];
}

export function firstWinState(evidence: FirstWinEvidence) {
  const steps = firstWinSteps(evidence);
  const next = steps.find((step) => !step.done && step.to) ?? null;
  return { steps, next, complete: steps.every((step) => step.done), xp: evidence.weekXp };
}

/** New accounts only, for three days; a closed banner stays closed. */
export function showFirstWin(
  createdAt: string | null | undefined,
  dismissed: boolean,
  now = new Date(),
): boolean {
  if (!createdAt || dismissed) return false;
  const ageHours = (now.getTime() - new Date(createdAt).getTime()) / 3_600_000;
  return ageHours >= 0 && ageHours <= FIRST_WIN_VISIBLE_HOURS;
}
