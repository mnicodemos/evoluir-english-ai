import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  dailyReadingEvidence,
  DAILY_READING_RUBRIC_VERSION,
} from "@/lib/pedagogy/activityEvidence";
import { measuredCefr } from "@/lib/pedagogy/cefr";
import { toleratePedagogicalFailure } from "@/lib/pedagogy/dualWrite";
import { persistActivityEvidence } from "@/lib/pedagogy/dualWriteCore";

import {
  dailyReadingMessages,
  fallbackReading,
  gradeReading,
  parseDailyReading,
  READING_CATEGORIES,
  READING_STYLES,
  readingLevel,
  readingThemeForDay,
  readingWeekDays,
  readingPlanDays,
  todaysPickForDay,
  type DailyReadingContent,
  type ReadingChoice,
  type ReadingLevel,
  type ReadingTheme,
} from "./dailyReading";
import {
  isMonthlyReadingDuplicate,
  normalizeReadingText,
  readingMonthStart,
  type ReadingHistoryEntry,
} from "./readingRotation";
import {
  fetchPublicDomainExcerpt,
  literaryReadingMessages,
  publicDomainBookForDay,
} from "./readingLibrary";
import { studyToday } from "./today";

export type DailyReading = {
  day: string;
  level: ReadingLevel;
  theme: ReadingTheme;
  /** True when the AI could not write today's text and a fixed one is shown. */
  fallback: boolean;
  /**
   * The fixed text is shown because today's text was still being written when
   * the wait ran out; it is finished in the background, so asking again brings it.
   */
  preparing: boolean;
  /** The category and style the student chose; null for "Today's pick". */
  choice: ReadingChoice | null;
  /**
   * A text of an earlier day of the week, opened again from the reading week:
   * practice only, it never closes a study day.
   */
  past: boolean;
  /**
   * The student already finished today's reading: their answers (when
   * recorded), score and the text they read (choice), so the page shows it
   * done instead of asking again. Other texts of the day are practice only.
   */
  completed: {
    score: number | null;
    answers: number[] | null;
    choice: ReadingChoice | null;
  } | null;
} & DailyReadingContent;

const choiceSchema = z
  .object({ category: z.enum(READING_CATEGORIES), style: z.enum(READING_STYLES) })
  .strict()
  .nullable();

/** The instant a São Paulo study day began, as a UTC ISO string. */
function dayStartIso(day: string) {
  return new Date(`${day}T00:00:00-03:00`).toISOString();
}

/** The student's reading of a day (today by default), if they finished it (one per day). */
async function readCompletion(
  userId: string,
  day: string = studyToday(),
): Promise<DailyReading["completed"]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const next = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const { data } = await supabaseAdmin
    .from("activities")
    .select("score, result")
    .eq("user_id", userId)
    .eq("activity_type", "daily_reading")
    .gte("created_at", dayStartIso(day))
    .lt("created_at", dayStartIso(next))
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const result = (data.result ?? {}) as { answers?: unknown; choice?: unknown };
  const answers =
    Array.isArray(result.answers) && result.answers.every((value) => Number.isInteger(value))
      ? (result.answers as number[])
      : null;
  const choice = choiceSchema.safeParse(result.choice ?? null);
  return { score: data.score ?? null, answers, choice: choice.success ? choice.data : null };
}

// daily_readings (migration 0072) and daily_reading_variants (0079) are read
// through a loose table type, like the Life+ AI tables in life.functions.ts.
type LooseQuery = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  select: (columns: string) => LooseQuery;
  eq: (column: string, value: unknown) => LooseQuery;
  maybeSingle: () => LooseQuery;
};
type LooseTable = {
  select: (columns: string) => LooseQuery;
  upsert: (rows: object, options: object) => LooseQuery;
};

async function readings(choice: ReadingChoice | null = null): Promise<LooseTable> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return (supabaseAdmin.from as unknown as (name: string) => LooseTable)(
    choice ? "daily_reading_variants" : "daily_readings",
  );
}

type ReadingRow = { theme?: string; content: DailyReadingContent };

type ReadingHistoryFilter = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  eq: (column: string, value: unknown) => ReadingHistoryFilter;
};
type ReadingHistoryTable = {
  select: (columns: string) => ReadingHistoryFilter;
  insert: (row: object) => PromiseLike<{ error: { message: string } | null }>;
};

async function monthlyReadingHistory(
  day: string,
  level: ReadingLevel,
): Promise<ReadingHistoryEntry[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const table = (supabaseAdmin.from as unknown as (name: string) => ReadingHistoryTable)(
    "reading_content_history",
  );
  const { data, error } = await table
    .select("title, normalized_text, source_key")
    .eq("month_start", readingMonthStart(day))
    .eq("level", level);
  if (error) throw new Error("Reading history could not be loaded: " + error.message);
  return (data ?? []) as ReadingHistoryEntry[];
}

async function reserveMonthlyReading(
  day: string,
  level: ReadingLevel,
  title: string,
  text: string,
  sourceKey: string,
  history: ReadingHistoryEntry[],
): Promise<boolean> {
  if (isMonthlyReadingDuplicate(title, text, history)) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const table = (supabaseAdmin.from as unknown as (name: string) => ReadingHistoryTable)(
    "reading_content_history",
  );
  const normalized = normalizeReadingText(text);
  const { error } = await table.insert({
    month_start: readingMonthStart(day),
    level,
    title,
    normalized_text: normalized,
    source_key: sourceKey,
  });
  if (error) {
    if (/duplicate|unique/i.test(error.message)) return false;
    throw new Error("Reading history could not be saved: " + error.message);
  }
  history.push({ title, normalized_text: normalized, source_key: sourceKey });
  return true;
}

async function readStored(day: string, level: ReadingLevel, choice: ReadingChoice | null = null) {
  const table = await readings(choice);
  let query = table
    .select(choice ? "content" : "theme, content")
    .eq("day", day)
    .eq("level", level);
  if (choice) query = query.eq("category", choice.category).eq("style", choice.style);
  const { data, error } = await query.maybeSingle();
  if (error) return null;
  return (data as ReadingRow | null) ?? null;
}

/**
 * Public-facing level intro video lookup. Reads only the authenticated student's
 * requested level; the underlying table is intentionally inaccessible to clients.
 */
export const getLevelIntroVideo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ level: z.enum(["a1", "a2", "b1", "b2", "c1", "c2", "business"]) })
      .strict()
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<string | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Students can retrieve only their own CEFR level. Business English is a
    // shared public learning path, so its single intro video is also available.
    if (data.level !== "business") {
      const { data: profile, error: profileError } = await supabaseAdmin
        .from("profiles")
        .select("level")
        .eq("id", context.userId)
        .maybeSingle();
      if (profileError || readingLevel(profile?.level) !== data.level) return null;
    }
    const { data: row, error } = await supabaseAdmin
      .from("level_intro_videos")
      .select("video_url")
      .eq("level", data.level)
      .maybeSingle();
    if (error) return null;
    return row?.video_url ?? null;
  });

/**
 * Today's reading for the student's level. The first student of a level on a
 * given day has it written by the AI and stored for everyone of that level;
 * the others read the stored copy with no AI call. When the AI fails, a fixed
 * reading is shown (not stored), so the page is never empty.
 */
export const loadDailyReading = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        choice: choiceSchema.optional(),
        /** An earlier day of the week to read again; today when absent. */
        day: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
      })
      .strict()
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<DailyReading> => {
    const today = studyToday();
    if (data.day && data.day !== today) {
      return pastReading(context.userId, data.day, data.choice ?? null);
    }
    const [reading, completed] = await Promise.all([
      todaysReading(context.userId, data.choice ?? null),
      readCompletion(context.userId),
    ]);
    return { ...reading, past: false, completed };
  });

/**
 * How long a student waits for a text nobody of their level has opened yet
 * today (owner report, 2026-12-13: B2, C1 and C2 sat on "Preparing" for 23 to
 * 36 s, the time the AI takes to write the longer texts). Past it, the fixed
 * text is shown and the writing goes on in the background.
 */
const READING_WAIT_MS = 15_000;

function fixedReading(
  day: string,
  level: ReadingLevel,
  choice: ReadingChoice | null,
  preparing: boolean,
): Omit<DailyReading, "completed" | "past"> {
  // The fixed texts: an everyday story at A1-A2, a reflection on habits above.
  const fallbackTheme: ReadingTheme = level === "a1" || level === "a2" ? "story" : "motivational";
  return {
    day,
    level,
    theme: fallbackTheme,
    fallback: true,
    preparing,
    choice,
    ...fallbackReading(level, choice ?? todaysPickForDay(day)),
  };
}

async function todaysReading(
  userId: string,
  choice: ReadingChoice | null,
): Promise<Omit<DailyReading, "completed" | "past">> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("level")
    .eq("id", userId)
    .maybeSingle();
  const level = readingLevel(profile?.level);
  const day = studyToday();
  const stored = await readStored(day, level, choice);
  if (stored?.content) {
    const theme = (stored.theme as ReadingTheme | undefined) ?? readingThemeForDay(day);
    return { day, level, theme, fallback: false, preparing: false, choice, ...stored.content };
  }
  const { keepAlive } = await import("./keepAlive.server");
  const started = Date.now();
  // Kept alive past the answer, so a text that outlasts the wait is still
  // stored for the retry and for the next student of the level.
  const writing = keepAlive(writeReading(userId, level, day, choice)).catch((error: unknown) => {
    console.error(
      "Daily reading could not be written: " + (error instanceof Error ? error.message : "unknown"),
    );
    return null;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waited = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), READING_WAIT_MS);
  });
  const result = await Promise.race([writing, waited]);
  clearTimeout(timer);
  if (result === "late") {
    console.error(
      `Daily reading still being written after ${Math.round((Date.now() - started) / 1000)} s ` +
        `(level ${level}, ${choice ? `${choice.category}/${choice.style}` : "today's pick"}); fixed text shown`,
    );
    return fixedReading(day, level, choice, true);
  }
  return result ?? fixedReading(day, level, choice, false);
}

/** The São Paulo study day after `day`. */
function nextStudyDay(day: string) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/**
 * Writes tomorrow's pick of a level ahead, in the background, once a student
 * of that level finishes today's reading, so the first student of the next
 * day opens it at once. It is shared content: the student's own daily quota
 * is not spent (ownerTask). Never throws.
 */
async function prepareTomorrowReading(userId: string, level: ReadingLevel, today: string) {
  try {
    const day = nextStudyDay(today);
    if ((await readStored(day, level, null))?.content) return;
    await writeReading(userId, level, day, null, true);
  } catch (error) {
    console.error(
      "Tomorrow's reading could not be prepared: " +
        (error instanceof Error ? error.message : "unknown"),
    );
  }
}

/**
 * A text of the last seven days, read again (owner request, 2026-10-30: each
 * day was isolated). Only a stored text: no AI call for a past day. The
 * student's answers of that day come back with it; answering again is
 * practice on the device.
 */
async function pastReading(
  userId: string,
  day: string,
  choice: ReadingChoice | null,
): Promise<DailyReading> {
  if (!readingWeekDays(studyToday()).includes(day)) {
    throw new Error("Only the readings of the last seven days can be opened again.");
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("level")
    .eq("id", userId)
    .maybeSingle();
  const level = readingLevel(profile?.level);
  const [stored, completed] = await Promise.all([
    readStored(day, level, choice),
    readCompletion(userId, day),
  ]);
  if (!stored?.content) throw new Error("This reading is no longer available.");
  const theme = (stored.theme as ReadingTheme | undefined) ?? readingThemeForDay(day);
  return {
    day,
    level,
    theme,
    fallback: false,
    preparing: false,
    choice,
    past: true,
    completed,
    ...stored.content,
  };
}

export type ReadingWeekDay = {
  day: string;
  /** Finished that day (the study-day reading). */
  done: boolean;
  score: number | null;
  /** The text read that day: its category and style, or null for the day's pick. */
  choice: ReadingChoice | null;
  /** A stored text the student can open again (never today, which is the page itself). */
  available: boolean;
  planned: boolean;
};

/**
 * The student's last seven days of reading for the week strip: which days
 * were finished, with the score, and which earlier texts can be read again.
 */
export const loadReadingWeek = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ReadingWeekDay[]> => {
    const today = studyToday();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: profile }, { data: rows }] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("level, study_days")
        .eq("id", context.userId)
        .maybeSingle(),
      supabaseAdmin
        .from("activities")
        .select("score, result, created_at")
        .eq("user_id", context.userId)
        .eq("activity_type", "daily_reading")
        .gte("created_at", dayStartIso(readingWeekDays(today)[0]!))
        .order("created_at", { ascending: true })
        .limit(20),
    ]);
    const level = readingLevel(profile?.level);
    const studyDays = (profile?.study_days as string[] | null) ?? null;
    const plannedDays = new Set(readingPlanDays(today, studyDays));
    const days = readingPlanDays(today, [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    const byDay = new Map<string, { score: number | null; choice: ReadingChoice | null }>();
    for (const row of rows ?? []) {
      const result = (row.result ?? {}) as { day?: unknown; choice?: unknown };
      const day =
        typeof result.day === "string" ? result.day : studyToday(new Date(row.created_at));
      const choice = choiceSchema.safeParse(result.choice ?? null);
      byDay.set(day, { score: row.score ?? null, choice: choice.success ? choice.data : null });
    }
    return Promise.all(
      days.map(async (day) => {
        const read = byDay.get(day);
        const choice = read?.choice ?? null;
        const available =
          day !== today && !!(await readStored(day, level, choice).catch(() => null))?.content;
        return {
          day,
          done: !!read,
          score: read?.score ?? null,
          choice,
          available,
          planned: plannedDays.has(day),
        };
      }),
    );
  });

/**
 * Today's text for the student's level (the AI writes it once per level), or
 * the text of the category and style they chose (once per level, day,
 * category and style, in daily_reading_variants).
 */
async function writeReading(
  userId: string,
  level: ReadingLevel,
  day: string,
  choice: ReadingChoice | null,
  ownerTask = false,
): Promise<Omit<DailyReading, "completed" | "past"> | null> {
  const theme = readingThemeForDay(day);

  const storedTheme = (row: ReadingRow) => (row.theme as ReadingTheme | undefined) ?? theme;
  // No thinking step (owner report, 2026-12-13: over half of each call's
  // tokens were thinking, 23 to 36 s for B2 to C2); the prompt's fixed shape
  // and the level check in parseDailyReading carry the quality.
  const speed = { fast: true, ...(ownerTask ? { ownerTask: true } : {}) };

  let content: DailyReadingContent | null = null;
  const sourceKey = choice ? `evo:${choice.category}:${choice.style}` : "evo:daily";
  try {
    const { callGateway } = await import("./ai-gateway.server");
    const history = await monthlyReadingHistory(day, level);
    const avoidRecent = history
      .slice(-24)
      .map((entry) => entry.title)
      .filter(Boolean);
    const book = choice ? null : publicDomainBookForDay(day);

    if (book) {
      try {
        const excerpt = await fetchPublicDomainExcerpt(book, day);
        const source = {
          kind: "public_domain" as const,
          bookId: book.id,
          title: book.title,
          author: book.author,
          authorDied: book.authorDied,
          sourceUrl: book.sourceUrl,
          gutenbergId: book.gutenbergId,
        };
        for (let attempt = 0; attempt < 3; attempt++) {
          const raw = await callGateway(
            literaryReadingMessages(level, book, excerpt, day, avoidRecent),
            true,
            {
              userId,
              operation: "lesson_generation",
              ...speed,
              cacheKey: `daily-reading:literature:${day}:${level}:${book.id}:attempt-${attempt}`,
            },
          );
          const adapted = parseDailyReading(raw, level);
          if (!adapted) continue;
          const candidate = { ...adapted, originalText: excerpt, source };
          const originalTitle = book.title + " · original excerpt · " + day;
          if (
            isMonthlyReadingDuplicate(originalTitle, excerpt, history) ||
            isMonthlyReadingDuplicate(candidate.title, candidate.text, history)
          ) {
            continue;
          }
          const sourceReserved = await reserveMonthlyReading(
            day,
            level,
            originalTitle,
            excerpt,
            "book-source:" + book.id,
            history,
          );
          if (!sourceReserved) {
            continue;
          }
          // The original and its CEFR adaptation are intentionally paired;
          // compare the adaptation against every other monthly entry, but not
          // against the source passage it was derived from.
          const adaptationHistory = history.filter(
            (entry) => entry.normalized_text !== normalizeReadingText(excerpt),
          );
          if (
            await reserveMonthlyReading(
              day,
              level,
              candidate.title,
              candidate.text,
              "book-adaptation:" + book.id,
              adaptationHistory,
            )
          ) {
            history.push(adaptationHistory[adaptationHistory.length - 1]!);
            content = candidate;
            break;
          }
        }
      } catch (error) {
        console.error(
          "Public-domain Reading source unavailable: " +
            (error instanceof Error ? error.message : "unknown"),
        );
      }
    }

    if (!content) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const raw = await callGateway(
          dailyReadingMessages(level, theme, day, choice ?? todaysPickForDay(day), avoidRecent),
          true,
          {
            userId,
            operation: "lesson_generation",
            ...speed,
            cacheKey: choice
              ? [
                  "daily-reading",
                  day,
                  level,
                  choice.category,
                  choice.style,
                  "attempt-" + attempt,
                ].join(":")
              : `daily-reading:${day}:${level}:attempt-${attempt}`,
          },
        );
        const candidate = parseDailyReading(raw, level);
        if (!candidate) continue;
        if (
          await reserveMonthlyReading(
            day,
            level,
            candidate.title,
            candidate.text,
            sourceKey,
            history,
          )
        ) {
          content = candidate;
          break;
        }
      }
    }
    if (!content) {
      console.error("Daily reading: no unique CEFR-valid text was produced after three attempts");
    }
  } catch (error) {
    console.error(
      "Daily reading could not be written: " + (error instanceof Error ? error.message : "unknown"),
    );
  }
  if (!content) {
    // Another student may have reserved and stored the winning text concurrently.
    const concurrentWinner = await readStored(day, level, choice);
    if (concurrentWinner?.content) {
      return {
        day,
        level,
        theme: storedTheme(concurrentWinner),
        fallback: false,
        preparing: false,
        choice,
        ...concurrentWinner.content,
      };
    }
  }
  if (!content) return null;

  // Another student of this level may have stored it meanwhile: keep theirs.
  const table = await readings(choice);
  await table.upsert(
    choice
      ? { day, level, category: choice.category, style: choice.style, content }
      : { day, level, theme, content },
    {
      onConflict: choice ? "day,level,category,style" : "day,level",
      ignoreDuplicates: true,
    },
  );
  const winner = await readStored(day, level, choice);
  if (winner?.content) {
    return {
      day,
      level,
      theme: storedTheme(winner),
      fallback: false,
      preparing: false,
      choice,
      ...winner.content,
    };
  }
  return { day, level, theme, fallback: false, preparing: false, choice, ...content };
}

/** The same operation key for a student's reading of a given day (UUID shape). */
async function readingOperationKey(userId: string, day: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`daily-reading:${userId}:${day}`),
    ),
  );
  const hex = [...bytes.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

/**
 * Today's reading finished: every question answered (any score). Graded here
 * against the stored text, recorded once a day as an activities row of type
 * "daily_reading", which closes the study day in credit_study_day (migration
 * 0073). Its minutes stay in the "reading" telemetry rows. Each answer is also
 * Reading evidence (migration 0074), the source of the Reading score.
 */
export const completeDailyReading = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        answers: z.array(z.number().int().min(0).max(3)).min(1).max(8),
        /** The student saw the fixed text (the AI had failed). */
        fallback: z.boolean(),
        /** The category and style read; null or absent for "Today's pick". */
        choice: choiceSchema.optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("level")
      .eq("id", context.userId)
      .maybeSingle();
    const level = readingLevel(profile?.level);
    const day = studyToday();
    const choice = data.choice ?? null;
    const stored = data.fallback ? null : await readStored(day, level, choice);
    // A chosen text is graded only against its stored copy.
    if (choice && !data.fallback && !stored?.content) {
      throw new Error("Your reading could not be saved.");
    }
    const reading = stored?.content ?? fallbackReading(level, choice ?? todaysPickForDay(day));
    if (data.answers.length !== reading.questions.length) {
      throw new Error("Answer every question of today's reading.");
    }
    const { score } = gradeReading(reading.questions, data.answers);
    const operationKey = await readingOperationKey(context.userId, day);

    const { error } = await supabaseAdmin.rpc("persist_authoritative_legacy_activity", {
      p_user_id: context.userId,
      p_source_type: "telemetry",
      p_operation_key: operationKey,
      p_source_id: null as unknown as string,
      p_activity_type: "daily_reading",
      p_title: `Daily reading: ${reading.title}`,
      p_duration_minutes: 0,
      p_score: score,
      p_scores: {},
      p_result: { level, day, answers: data.answers, choice },
    });
    if (error) {
      console.error(`Daily reading could not be recorded: ${error.message}`);
      throw new Error("Your reading could not be saved.");
    }
    // Once a day per student (same operation key); a failure is recorded and
    // never breaks the reading the student just finished.
    await toleratePedagogicalFailure(async () =>
      persistActivityEvidence({
        userId: context.userId,
        sourceType: "reading",
        operationKey,
        rubricVersion: DAILY_READING_RUBRIC_VERSION,
        evidence: dailyReadingEvidence({
          correct: reading.questions.map(
            (question, index) => data.answers[index] === question.answer,
          ),
          day,
          itemCefr: measuredCefr(level.toUpperCase()),
        }),
      }),
    );
    // The next day's pick of this level is written ahead, so its first
    // student does not wait for the AI.
    if (!choice) {
      const { keepAlive } = await import("./keepAlive.server");
      void keepAlive(prepareTomorrowReading(context.userId, level, day));
    }
    return { score };
  });
