// The 7-day Premium trial journey (owner request, 2026-12-13): one mission a
// day while the first subscription's free days run, the student's progress
// and what they would lose on the day before the last, the price stated
// plainly, and one invitation back in the 24 hours after a trial ended
// without a subscription. In-app only (Dashboard chip and bell): pushes and
// their hours are unchanged. Only real features are named, the same list as
// the Premium page; the prices are the Premium page's.

import type { JourneyMessage } from "./campaignJourney";

const DAY_MS = 86_400_000;
/** A subscription whose first period is this short is a free trial (7 days; 15 on Black Friday). */
export const TRIAL_MAX_DAYS = 16;
/** How long after a trial ended the invitation back is shown. */
export const TRIAL_RECOVERY_MS = DAY_MS;

export const PREMIUM_PRICE = { monthly: "R$ 79,90", yearly: "R$ 799,90" } as const;

export type TrialPosition = {
  /** 1..total while the trial runs; total + 1 during the recovery day. */
  day: number;
  total: number;
};

/** Where `now` falls in a trial that started at `startedAt` and ends at `endsAt`. */
export function trialPosition(
  startedAt: string | Date,
  endsAt: string | Date,
  now: Date = new Date(),
): TrialPosition | null {
  const start = new Date(startedAt).getTime();
  const end = new Date(endsAt).getTime();
  const at = now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || at < start) return null;
  const total = Math.round((end - start) / DAY_MS);
  if (total < 1 || total > TRIAL_MAX_DAYS) return null;
  if (at >= end) return at < end + TRIAL_RECOVERY_MS ? { day: total + 1, total } : null;
  return { day: Math.min(total, Math.floor((at - start) / DAY_MS) + 1), total };
}

export type TrialJourneyState = TrialPosition & {
  /** The student cancelled: nothing is charged, Premium ends with the trial. */
  canceled: boolean;
  interval: "monthly" | "yearly";
  endsAt: string;
  /** What the student did since the trial started. */
  conversations: number;
  lessons: number;
  studyDays: number;
};

const MISSIONS: readonly Omit<JourneyMessage, "day">[] = [
  {
    title: "Trial day {day} of {total}: talk to EVO",
    body: "Today's mission: 5 minutes of conversation with EVO. Premium gives you 5x more AI practice every day.",
    cta: "Talk to EVO",
    to: "/coach",
  },
  {
    title: "Trial day {day} of {total}: a video call",
    body: "Today's mission: an informal video call with EVO, like with a friend, to lose the fear of speaking.",
    cta: "Call EVO",
    to: "/call",
  },
  {
    title: "Trial day {day} of {total}: your writing corrected",
    body: "Today's mission: write 5 lines about your day and see EVO correct them on the spot.",
    cta: "Correct my text",
    to: "/writing",
  },
  {
    title: "Trial day {day} of {total}: review your mistakes",
    body: "Today's mission: review your recent mistakes so they do not become habits.",
    cta: "My mistakes",
    to: "/mistakes",
  },
  {
    title: "Trial day {day} of {total}: see how far you came",
    body: "Today's mission: one more conversation with EVO, then look at your skills in My Progress.",
    cta: "See my progress",
    to: "/progress",
  },
];

/**
 * Today's message of the trial. The day before the last shows the progress
 * made and what ends with Premium; the last day and the day before state the
 * price and the date; the day after an ended trial invites the student back.
 */
export function trialMessage(state: TrialJourneyState): JourneyMessage {
  const { day, total, canceled } = state;
  if (day > total) {
    return {
      day,
      title: "Your Premium trial has ended",
      body: "Your progress is saved and your lessons stay open. Come back to Premium for {price}{per}: 5x more AI practice, Shorts and the full Life+ AI.",
      cta: "See plans",
      to: "/premium",
    };
  }
  if (day === total) {
    return canceled
      ? {
          day,
          title: "Last day of your Premium trial",
          body: "Nothing will be charged. To keep 5x more AI practice, Shorts and the full Life+ AI, subscribe for {price}{per}.",
          cta: "Keep Premium",
          to: "/premium",
        }
      : {
          day,
          title: "Last day of your Premium trial",
          body: "From {date} your subscription is {price}{per}. You can cancel any time in My Subscription.",
          cta: "My Subscription",
          to: "/premium",
        };
  }
  if (day === total - 1 && total >= 3) {
    return canceled
      ? {
          day,
          title: "Your trial so far: {n} conversations, {lessons} lessons, {days} study days",
          body: "On {date} you would lose 5x more AI practice, Shorts, Business English and the full Life+ AI. Keeping them is {price}{per}.",
          cta: "Keep Premium",
          to: "/premium",
        }
      : {
          day,
          title: "Your trial so far: {n} conversations, {lessons} lessons, {days} study days",
          body: "You keep 5x more AI practice, Shorts, Business English and the full Life+ AI. From {date} it is {price}{per}; cancel any time in My Subscription.",
          cta: "My Subscription",
          to: "/premium",
        };
  }
  const mission = MISSIONS[(day - 1) % MISSIONS.length]!;
  return { day, ...mission };
}

/** Fills the placeholders of a translated trial text. */
export function fillTrial(
  text: string,
  state: TrialJourneyState,
  lang: "pt" | "en",
): string {
  const date = new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(state.endsAt));
  const per =
    state.interval === "yearly"
      ? lang === "pt"
        ? "/ano"
        : "/year"
      : lang === "pt"
        ? "/mês"
        : "/month";
  return text
    .replace("{day}", String(Math.min(state.day, state.total)))
    .replace("{total}", String(state.total))
    .replace("{n}", String(state.conversations))
    .replace("{lessons}", String(state.lessons))
    .replace("{days}", String(state.studyDays))
    .replace("{date}", date)
    .replace("{price}", PREMIUM_PRICE[state.interval])
    .replace("{per}", per);
}

/** Every English text of the trial journey, for the translation check. */
export function trialJourneyTexts(): string[] {
  const base: TrialJourneyState = {
    day: 1,
    total: 7,
    canceled: false,
    interval: "monthly",
    endsAt: "2026-12-21T12:00:00Z",
    conversations: 0,
    lessons: 0,
    studyDays: 0,
  };
  const texts = new Set<string>(["Premium trial · day {day} of {total}", "Premium trial ended"]);
  for (const canceled of [false, true]) {
    for (let day = 1; day <= 8; day++) {
      const message = trialMessage({ ...base, day, canceled });
      texts.add(message.title).add(message.body).add(message.cta);
    }
  }
  return [...texts];
}
