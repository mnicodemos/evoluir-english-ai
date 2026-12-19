/**
 * The daily AI limits a student can see on the Premium page (test report,
 * 2026-12-11: "with a daily limit" named no quantity). The numbers are the
 * ones the server enforces (ai_limits), read at request time, never typed
 * into the page.
 */
export type PlanLimit = { free: number; premium: number };

export type PlanLimits = {
  /** AI Teacher messages a day. */
  teacher: PlanLimit | null;
  /** EVO's replies a day in AI Speaking and the video call. */
  talking: PlanLimit | null;
  /** Writing corrections a day. */
  writing: PlanLimit | null;
};

type LimitRow = {
  operation: string;
  daily_limit: number | null;
  premium_daily_limit: number | null;
  enabled?: boolean | null;
};

const OPERATION: Record<keyof PlanLimits, string> = {
  teacher: "teacher",
  talking: "talking",
  writing: "writing_correction",
};

/**
 * Each limit on its own: one missing row hides only its own number, never
 * the other two (owner test, 2026-12-19: no numeric limit was shown in any
 * account). Null only when none of the three can be read.
 */
export function planLimitsFromRows(rows: readonly LimitRow[]): PlanLimits | null {
  const pick = (operation: string): PlanLimit | null => {
    const row = rows.find((item) => item.operation === operation);
    const free = Number(row?.daily_limit);
    const premium = Number(row?.premium_daily_limit);
    if (!row || !(free > 0) || !(premium > 0)) return null;
    return { free, premium };
  };
  const teacher = pick(OPERATION.teacher);
  const talking = pick(OPERATION.talking);
  const writing = pick(OPERATION.writing);
  return teacher || talking || writing ? { teacher, talking, writing } : null;
}
