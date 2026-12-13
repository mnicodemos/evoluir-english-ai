// The signup funnel the owner follows during a campaign (owner request,
// 2026-12-13): of the students who signed up in a period, how many finished
// a first lesson, came back the next day, tapped "subscribe" and subscribed,
// by level and by plan. Pure rules over São Paulo dates, so the Admin numbers
// are testable without the database. Admins are left out by the caller.

export type FunnelStudent = {
  id: string;
  /** São Paulo day of the signup (yyyy-mm-dd). */
  joined: string;
  /** Profile level (a1..c2), or null before the placement. */
  level: string | null;
  /** The plan interval of the student's subscription, when there is one. */
  planInterval: string | null;
};

export type FunnelInput = {
  students: readonly FunnelStudent[];
  /** Students with at least one completed lesson. */
  firstLesson: ReadonlySet<string>;
  /** The days each student did something (activity, lesson). */
  activeDays: ReadonlyMap<string, ReadonlySet<string>>;
  /** Students who opened the checkout, with the plan tapped last. */
  checkoutClicks: ReadonlyMap<string, string | null>;
  /** Students whose subscription grants access: "trial" or "paid". */
  subscribed: ReadonlyMap<string, "trial" | "paid">;
};

export type FunnelRow = {
  key: string;
  signups: number;
  firstLesson: number;
  /** Signed up at least a day ago, so the next day can be measured. */
  d1Eligible: number;
  d1Returned: number;
  checkoutClicks: number;
  trials: number;
  paid: number;
};

export type CampaignFunnel = {
  days: number;
  total: FunnelRow;
  byLevel: FunnelRow[];
  /** Clicks and subscriptions by plan (monthly, yearly). */
  byPlan: FunnelRow[];
};

const LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2"] as const;
const PLANS = ["monthly", "yearly"] as const;

function nextDay(day: string) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function emptyRow(key: string): FunnelRow {
  return {
    key,
    signups: 0,
    firstLesson: 0,
    d1Eligible: 0,
    d1Returned: 0,
    checkoutClicks: 0,
    trials: 0,
    paid: 0,
  };
}

function add(row: FunnelRow, student: FunnelStudent, input: FunnelInput, today: string) {
  row.signups += 1;
  if (input.firstLesson.has(student.id)) row.firstLesson += 1;
  if (student.joined < today) {
    row.d1Eligible += 1;
    if (input.activeDays.get(student.id)?.has(nextDay(student.joined))) row.d1Returned += 1;
  }
  if (input.checkoutClicks.has(student.id)) row.checkoutClicks += 1;
  const subscription = input.subscribed.get(student.id);
  if (subscription === "trial") row.trials += 1;
  if (subscription === "paid") row.paid += 1;
}

/** The funnel of the students who signed up in the last `days` days (today included). */
export function campaignFunnel(input: FunnelInput, today: string, days: number): CampaignFunnel {
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - (days - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const total = emptyRow("total");
  const byLevel = new Map<string, FunnelRow>(LEVELS.map((level) => [level, emptyRow(level)]));
  const byPlan = new Map<string, FunnelRow>(PLANS.map((plan) => [plan, emptyRow(plan)]));
  for (const student of input.students) {
    if (student.joined < since || student.joined > today) continue;
    add(total, student, input, today);
    const level = (student.level ?? "").toLowerCase();
    const levelRow = byLevel.get(level) ?? byLevel.get("—") ?? emptyRow("—");
    byLevel.set(levelRow.key, levelRow);
    add(levelRow, student, input, today);
    // By plan: the plan subscribed to, else the plan tapped at the checkout.
    const plan = input.subscribed.has(student.id)
      ? student.planInterval
      : (input.checkoutClicks.get(student.id) ?? null);
    const planRow = plan ? byPlan.get(plan) : undefined;
    if (planRow) add(planRow, student, input, today);
  }
  return {
    days,
    total,
    byLevel: [...byLevel.values()].filter((row) => row.key !== "—" || row.signups > 0),
    byPlan: [...byPlan.values()],
  };
}

/** "3 (60%)" for a step of the funnel; "0" with no base. */
export function funnelShare(count: number, base: number): string {
  return base > 0 ? `${count} (${Math.round((count / base) * 100)}%)` : String(count);
}
