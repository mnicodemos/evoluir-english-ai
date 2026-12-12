// Student-facing failures for the owner (reliability request, 2026-12-11):
// every failure of audio, voice, AI Teacher, AI Speaking, Vocabulary or saving
// progress is stored with when, who, level, plan, screen, action and the cause
// the service returned. Pure rules, tested; no typed text or lesson content is
// ever part of a record.

import { scrubErrorText } from "@/lib/serverErrors";

export const STUDENT_ERROR_AREAS = [
  "Voz",
  "Áudio (microfone)",
  "Professor de IA",
  "Fala com IA",
  "Vocabulário",
  "Progresso",
  "Outros",
] as const;
export type StudentErrorArea = (typeof STUDENT_ERROR_AREAS)[number];

export type StudentErrorInput = {
  area?: StudentErrorArea;
  /** What the student was doing, in a few fixed words (never typed text). */
  action: string;
  /** The message the service returned, or the one shown on screen. */
  cause: string;
  status?: number;
  code?: string;
  screen?: string;
};

export type StudentErrorRow = {
  createdAt: string;
  userId: string;
  student: string;
  level: string | null;
  plan: string | null;
  area: string;
  screen: string;
  action: string;
  cause: string;
  status: number | null;
  code: string | null;
};

/** The voice's per-minute limit, recorded so the owner can size the key's plan. */
export const VOICE_RATE_LIMIT_CODE = "voice_rate_limit";
/** The limit answered, and the automatic retry got the audio: no notice shown. */
export const VOICE_RATE_LIMIT_RECOVERED_CODE = "voice_rate_limit_recovered";

/** A path without ids, so the same screen groups together: /learning/:id. */
export function errorScreen(pathname: string): string {
  const path = (pathname.split(/[?#]/)[0] ?? "/")
    .split("/")
    .map((part) =>
      /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(part) || /^\d+$/.test(part) || part.length > 24
        ? ":id"
        : part,
    )
    .join("/");
  return (path || "/").slice(0, 80);
}

const SCREEN_AREAS: Array<[RegExp, StudentErrorArea]> = [
  [/^\/teacher/, "Professor de IA"],
  [/^\/(coach|call)/, "Fala com IA"],
  [/^\/vocabulary/, "Vocabulário"],
  [/^\/(learning|writing|listening|reading|mistakes|business)/, "Progresso"],
];

/** The area a failure belongs to when the code that failed did not name one. */
export function areaForScreen(screen: string): StudentErrorArea {
  return SCREEN_AREAS.find(([pattern]) => pattern.test(screen))?.[1] ?? "Outros";
}

/** One record ready to store: fixed sizes, no emails, ids or tokens. */
export function cleanStudentError(input: StudentErrorInput, pathname: string) {
  const screen = errorScreen(input.screen ?? pathname);
  return {
    area: input.area ?? areaForScreen(screen),
    screen,
    action: scrubErrorText(input.action).slice(0, 80) || "—",
    cause: scrubErrorText(input.cause) || "—",
    ...(typeof input.status === "number" && Number.isFinite(input.status)
      ? { status: Math.trunc(input.status) }
      : {}),
    ...(input.code ? { code: input.code.slice(0, 60) } : {}),
  };
}

/** The same failure is sent once in this time, and at most this many a minute. */
export const REPORT_REPEAT_MS = 30_000;
export const REPORTS_PER_MINUTE = 12;

/** Decides, from what was already sent, whether this failure is sent now. */
export function createReportThrottle() {
  const last = new Map<string, number>();
  let minuteStart = 0;
  let minuteCount = 0;
  return (key: string, now: number) => {
    if (now - (last.get(key) ?? -Infinity) < REPORT_REPEAT_MS) return false;
    if (now - minuteStart >= 60_000) {
      minuteStart = now;
      minuteCount = 0;
    }
    if (minuteCount >= REPORTS_PER_MINUTE) return false;
    minuteCount += 1;
    last.set(key, now);
    if (last.size > 200) last.clear();
    return true;
  };
}

export type StudentErrorGroup = {
  area: string;
  screen: string;
  level: string;
  cause: string;
  count: number;
  students: number;
  lastAt: string;
  /** Three or more of the same failure: worth looking at first. */
  repeated: boolean;
};

export const REPEATED_FROM = 3;

/** The same failure on the same screen and level, most frequent first. */
export function groupStudentErrors(rows: StudentErrorRow[]): StudentErrorGroup[] {
  const groups = new Map<string, StudentErrorGroup & { ids: Set<string> }>();
  for (const row of rows) {
    const level = row.level ?? "—";
    const key = [row.area, row.screen, level, row.cause].join("|");
    const group = groups.get(key) ?? {
      area: row.area,
      screen: row.screen,
      level,
      cause: row.cause,
      count: 0,
      students: 0,
      lastAt: row.createdAt,
      repeated: false,
      ids: new Set<string>(),
    };
    group.count += 1;
    group.ids.add(row.userId);
    if (row.createdAt > group.lastAt) group.lastAt = row.createdAt;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ ids, ...group }) => ({
      ...group,
      students: ids.size,
      repeated: group.count >= REPEATED_FROM,
    }))
    .sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
}

/**
 * How many times the voice's per-minute limit was hit, by day (São Paulo):
 * `count` is the times the student saw the busy notice, `recovered` the times
 * the automatic retry got the audio and nothing was shown.
 */
export function voiceLimitByDay(
  rows: StudentErrorRow[],
): Array<{ day: string; count: number; recovered: number }> {
  const days = new Map<string, { count: number; recovered: number }>();
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
  for (const row of rows) {
    const shown = row.code === VOICE_RATE_LIMIT_CODE;
    if (!shown && row.code !== VOICE_RATE_LIMIT_RECOVERED_CODE) continue;
    const day = format.format(new Date(row.createdAt));
    const entry = days.get(day) ?? { count: 0, recovered: 0 };
    if (shown) entry.count += 1;
    else entry.recovered += 1;
    days.set(day, entry);
  }
  return [...days.entries()]
    .map(([day, entry]) => ({ day, ...entry }))
    .sort((a, b) => b.day.localeCompare(a.day));
}

/** The busy-voice records by screen, level and plan, most frequent first. */
export function voiceLimitBreakdown(
  rows: StudentErrorRow[],
): Array<{ screen: string; level: string; plan: string; count: number; recovered: number }> {
  const groups = new Map<
    string,
    { screen: string; level: string; plan: string; count: number; recovered: number }
  >();
  for (const row of rows) {
    const shown = row.code === VOICE_RATE_LIMIT_CODE;
    if (!shown && row.code !== VOICE_RATE_LIMIT_RECOVERED_CODE) continue;
    const screen = row.screen || "—";
    const level = (row.level || "—").toUpperCase();
    const plan = row.plan || "—";
    const key = [screen, level, plan].join("|");
    const entry = groups.get(key) ?? { screen, level, plan, count: 0, recovered: 0 };
    if (shown) entry.count += 1;
    else entry.recovered += 1;
    groups.set(key, entry);
  }
  return [...groups.values()].sort(
    (a, b) => b.count + b.recovered - (a.count + a.recovered) || a.screen.localeCompare(b.screen),
  );
}
