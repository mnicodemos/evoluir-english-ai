import { randomUUID } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

import { blackFridayPush } from "@/lib/billing/blackFriday";
import { profileIsPremium } from "@/lib/billing/subscriptionView";
import { leagueLevelOf } from "@/lib/level";
import {
  finalTestUnlockedAt,
  finalTestUnlockedPush,
  goalStepsLinePt,
  lifeTasksLinePt,
  READING_REMINDER_LINE_PT,
  lifeTasksReminder,
  studyReminder,
  wordOfDayBody,
  type PlanTaskForPush,
} from "@/lib/reviewReminder";
import { finalTestLessonsRequired, getCoreCurriculum } from "@/lib/curriculum";
import { studyDayStartIso, studyToday } from "@/lib/today";
import { weekStartOf } from "@/lib/streakFreeze";
import {
  isLeagueResetDay,
  isWeeklyReportDay,
  LEAGUE_RESET_LINE,
  leaguePositions,
  weekStartIso,
  weeklyReportMessage,
} from "@/lib/weeklyReport";

/** Small per-level fallback when the shared word bank has nothing new. */
const FALLBACK_WORDS: Record<string, { word: string; translation: string; meaning: string }[]> = {
  a1: [
    { word: "breakfast", translation: "café da manhã", meaning: "the first meal of the day" },
    { word: "neighbor", translation: "vizinho", meaning: "a person who lives near you" },
  ],
  a2: [
    {
      word: "borrow",
      translation: "pegar emprestado",
      meaning: "to take something you will give back",
    },
  ],
  b1: [{ word: "improve", translation: "melhorar", meaning: "to make something better" }],
  b2: [{ word: "outcome", translation: "resultado", meaning: "the final result of a process" }],
  c1: [
    {
      word: "nuanced",
      translation: "sutil, com nuances",
      meaning: "showing small but important differences",
    },
  ],
  c2: [{ word: "ubiquitous", translation: "onipresente", meaning: "found everywhere" }],
};

/** Constant-time comparison, so response timing never reveals the scheduler key. */
async function sameSecret(provided: string, expected: string) {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(provided), digest(expected));
}

/**
 * Runs `task` over `items` with at most `limit` running at once. One item that
 * fails is logged and skipped: it used to reject the whole run, so a single
 * student's error left every student without the push (audit, 2026-10-24).
 */
async function forEachLimited<T>(items: T[], limit: number, task: (item: T) => Promise<void>) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      try {
        await task(items[next++]!);
      } catch (error) {
        console.error("daily-push: one item skipped", error);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/** The API's maximum rows per request, and ids per profiles request. */
const PAGE_SIZE = 1000;
const PROFILE_CHUNK = 200;

function hashIndex(seed: string, size: number) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return size ? h % size : 0;
}

export const Route = createFileRoute("/api/public/cron/daily-push")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const body = (await request.json().catch(() => ({}))) as { kind?: string };
        const attemptId = request.headers.get("x-cron-attempt-id")?.trim() || randomUUID();
        const attemptStarted = Date.now();
        const { error: attemptInsertError } = await supabaseAdmin
          .from("push_cron_attempts")
          .insert({
            request_id: attemptId,
            requested_kind: body.kind ?? "word",
            status: "received",
          });
        if (attemptInsertError) {
          console.error(
            `daily-push: attempt ${attemptId} could not be recorded: ${attemptInsertError.message}`,
          );
        }

        // Caller must present the scheduler key that only the database knows.
        const provided = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
        const { data: keyRow } = await supabaseAdmin
          .from("push_cron_key")
          .select("key")
          .eq("id", 1)
          .maybeSingle();
        if (!provided || !keyRow?.key || !(await sameSecret(provided, keyRow.key))) {
          const { error } = await supabaseAdmin
            .from("push_cron_attempts")
            .update({
              updated_at: new Date().toISOString(),
              status: "auth_failed",
              http_status: 401,
              error: "Unauthorized",
              duration_ms: Date.now() - attemptStarted,
            })
            .eq("request_id", attemptId);
          if (error) {
            console.error(
              `daily-push: attempt ${attemptId} auth failure could not be recorded: ${error.message}`,
            );
          }
          return new Response("Unauthorized", { status: 401 });
        }

        const { error: processingError } = await supabaseAdmin
          .from("push_cron_attempts")
          .update({ status: "processing", updated_at: new Date().toISOString() })
          .eq("request_id", attemptId);
        if (processingError) {
          console.error(
            `daily-push: attempt ${attemptId} processing state could not be recorded: ${processingError.message}`,
          );
        }

        // The scheduler (pg_net) may stop waiting before the pushes are out; the
        // host keeps the work running so every student still gets the push.
        const { keepAlive } = await import("@/lib/keepAlive.server");
        return keepAlive(runDailyPush(body.kind, supabaseAdmin, attemptId));
      },
    },
  },
});

type SupabaseAdmin = typeof import("@/integrations/supabase/client.server").supabaseAdmin;

type RunReport = {
  kind: string;
  devices: number;
  sent: number;
  failed: number;
  removed: number;
  error: string | null;
};

/**
 * Runs the daily push and records the run in push_runs, so the Admin can tell
 * when a scheduled push failed or did not run. The morning run (and any run
 * that fails) also sends the admins a push when something needs attention.
 */
async function runDailyPush(
  requestedKind: string | undefined,
  supabaseAdmin: SupabaseAdmin,
  attemptId: string,
) {
  const started = Date.now();
  const report: RunReport = {
    kind: requestedKind ?? "word",
    devices: 0,
    sent: 0,
    failed: 0,
    removed: 0,
    error: null,
  };
  let response: Response;
  try {
    response = await sendDailyPush(requestedKind, supabaseAdmin, report);
  } catch (error) {
    report.error = error instanceof Error ? error.message : String(error);
    response = Response.json({ kind: report.kind, error: report.error }, { status: 500 });
  }
  const { error: recordError } = await supabaseAdmin.from("push_runs").insert({
    ...report,
    error: report.error?.slice(0, 500) ?? null,
    duration_ms: Date.now() - started,
  });
  if (recordError) console.error(`daily-push: run not recorded: ${recordError.message}`);
  const { error: attemptUpdateError } = await supabaseAdmin
    .from("push_cron_attempts")
    .update({
      updated_at: new Date().toISOString(),
      status: report.error || recordError ? "failed" : "completed",
      resolved_kind: report.kind,
      http_status: response.status,
      devices: report.devices,
      sent: report.sent,
      failed: report.failed,
      error: (report.error ?? recordError?.message ?? null)?.slice(0, 500) ?? null,
      duration_ms: Date.now() - started,
    })
    .eq("request_id", attemptId);
  if (attemptUpdateError) {
    console.error(
      `daily-push: attempt ${attemptId} final state not recorded: ${attemptUpdateError.message}`,
    );
  }
  // Launch campaign: plans whose 10 free Premium days are over go back to free.
  try {
    const { expireCampaignPremium } = await import("@/lib/premiumCampaign.server");
    await expireCampaignPremium(supabaseAdmin);
  } catch (error) {
    console.error("daily-push: campaign expiry failed", error);
  }
  // Server errors are kept for 30 days (migration 0062); a missing table is ignored.
  await supabaseAdmin
    .from("server_errors")
    .delete()
    .lt("created_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());
  if (report.kind === "word" || report.error) {
    try {
      const { alertAdmins } = await import("@/lib/opsAlerts.server");
      await alertAdmins(supabaseAdmin);
    } catch (error) {
      console.error("daily-push: admin alert failed", error);
    }
  }
  return response;
}

/** Builds and sends the daily push for every registered device. */
async function sendDailyPush(
  requestedKind: string | undefined,
  supabaseAdmin: SupabaseAdmin,
  report: RunReport,
): Promise<Response> {
  // Sunday's evening reminder becomes the weekly EVO report (one push, same schedule).
  const kind =
    requestedKind === "weekly" || (requestedKind === "reminder" && isWeeklyReportDay())
      ? "weekly"
      : requestedKind === "reminder"
        ? "reminder"
        : "word";
  report.kind = kind;

  const { fcmCredentials, sendFcm } = await import("@/lib/fcm.server");
  const credentials = fcmCredentials();
  if (!credentials) {
    report.error = "Push not configured";
    return Response.json({ error: report.error }, { status: 500 });
  }
  // Every device, page by page: one select stops at 1,000 rows, which would
  // silently leave the rest of the class without the push (audit, 2026-10-24).
  const tokens: { user_id: string; token: string }[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data: page, error } = await supabaseAdmin
      .from("push_tokens")
      .select("user_id, token")
      .order("token")
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      report.error = error.message;
      return Response.json({ error: error.message }, { status: 500 });
    }
    tokens.push(...(page ?? []));
    if (!page || page.length < PAGE_SIZE) break;
  }
  const userIds = [...new Set(tokens.map((t) => t.user_id))];
  if (userIds.length === 0) return Response.json({ sent: 0 });

  // Profiles in chunks, so the id list never makes the request too long.
  const profiles: {
    id: string;
    level: string | null;
    max_level: string | null;
    last_activity_date: string | null;
    streak_days: number | null;
    league_opt_in: boolean | null;
    plan: string | null;
    plan_expires_at: string | null;
  }[] = [];
  for (let at = 0; at < userIds.length; at += PROFILE_CHUNK) {
    const { data: chunk } = await supabaseAdmin
      .from("profiles")
      .select(
        "id, level, max_level, last_activity_date, streak_days, league_opt_in, plan, plan_expires_at",
      )
      .in("id", userIds.slice(at, at + PROFILE_CHUNK));
    profiles.push(...(chunk ?? []));
  }
  // Same study day as credit_study_day (America/Sao_Paulo).
  const today = studyToday();

  const messages = new Map<string, { title: string; body: string; path: string }>();
  const weekStart = weekStartIso();

  // Weekly league: final positions per league level (the highest level
  // reached, as weekly_league groups it), from the same XP rule the
  // ranking uses (league_week_xp), for the levels of students who joined.
  const leagueByUser = new Map<string, { position: number; total: number; level: string }>();
  if (kind === "weekly") {
    const leagueWeek = weekStartOf(today);
    const levels = [
      ...new Set(
        (profiles ?? [])
          .filter((p) => p.league_opt_in)
          .map(leagueLevelOf)
          .filter((level): level is string => !!level),
      ),
    ];
    const { data: joined } = levels.length
      ? await supabaseAdmin
          .from("profiles")
          .select("id, level, max_level")
          .eq("league_opt_in", true)
      : { data: [] };
    for (const level of levels) {
      const members = (joined ?? []).filter((member) => leagueLevelOf(member) === level);
      const entries = await Promise.all(
        members.map(async (member) => {
          const { data: xp, error: xpError } = await supabaseAdmin.rpc("league_week_xp", {
            p_user_id: member.id,
            p_week_start: leagueWeek,
          });
          return { id: member.id, xp: typeof xp === "number" ? xp : 0, failed: !!xpError };
        }),
      );
      // A partial ranking would show wrong positions: leave the league line out.
      if (entries.some((entry) => entry.failed)) continue;
      const positions = leaguePositions(entries);
      for (const [id, position] of positions) {
        leagueByUser.set(id, { position, total: entries.length, level });
      }
    }
  }

  // Vocabulary reviews whose date has arrived (same rule as isDue): they
  // ride on the existing word and reminder pushes, never a push of their own.
  const nowIso = new Date().toISOString();
  const dueReviews = async (userId: string) => {
    const { count } = await supabaseAdmin
      .from("user_vocabulary")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .lte("next_review_at", nowIso)
      .lt("mastery_level", 100);
    return count ?? 0;
  };

  // The study plan's day to do now (today or a missed day), the same plan
  // the student sees; a failure only leaves the plan line out.
  const planTask = async (userId: string): Promise<PlanTaskForPush> => {
    try {
      const { loadStudyPlanFor } = await import("@/lib/studyPlan.server");
      const { plan } = await loadStudyPlanFor(userId);
      const next = plan.nextIndex === null ? null : plan.days[plan.nextIndex];
      return next && (next.status === "today" || next.status === "missed")
        ? { title: next.title, status: next.status }
        : null;
    } catch {
      return null;
    }
  };

  // When the student's Final Test opened: the completion of the core lesson
  // that reached 21 of 30. Returns it only when that was in the last 24 h.
  const finalTestJustUnlocked = async (userId: string, level: string) => {
    try {
      const core = getCoreCurriculum(level);
      const required = finalTestLessonsRequired(core.length);
      const { data: rows } = await supabaseAdmin
        .from("lessons")
        .select("id")
        .eq("created_by", userId)
        .in(
          "curriculum_key",
          core.map((lesson) => lesson.key),
        );
      const ids = (rows ?? []).map((row) => row.id as string);
      if (ids.length < required) return null;
      const { data: done } = await supabaseAdmin
        .from("user_lessons")
        .select("completed_at")
        .eq("user_id", userId)
        .in("lesson_id", ids)
        .not("completed_at", "is", null);
      const unlockedAt = finalTestUnlockedAt(
        (done ?? []).map((row) => row.completed_at as string),
        required,
      );
      return unlockedAt && Date.now() - unlockedAt < 24 * 60 * 60 * 1000 ? { required } : null;
    } catch {
      return null;
    }
  };

  // Today's daily reading finished (one "daily_reading" activity per day).
  const readingDoneToday = async (userId: string) => {
    const { count, error } = await supabaseAdmin
      .from("activities")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("activity_type", "daily_reading")
      .gte("created_at", studyDayStartIso());
    // Unknown counts as done, so a failed read never adds a wrong line.
    return error ? true : (count ?? 0) > 0;
  };

  // Today's goal steps still open (finishing them all closes the study day;
  // user request, 2026-10-23); a failed read counts as none.
  const openGoalSteps = async (userId: string) => {
    const { count, error } = await (
      supabaseAdmin.from as unknown as (name: string) => {
        select: (
          columns: string,
          options: { count: "exact"; head: true },
        ) => {
          eq: (
            column: string,
            value: string,
          ) => {
            eq: (
              column: string,
              value: string,
            ) => {
              is: (
                column: string,
                value: null,
              ) => Promise<{ count: number | null; error: unknown }>;
            };
          };
        };
      }
    )("plus_goal_steps")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("day", today)
      .is("done_at", null);
    return error ? 0 : (count ?? 0);
  };

  // Life+ AI tasks of the day still open (user request: notify them); a
  // failure only leaves the line out.
  const openLifeTasks = async (userId: string) => {
    try {
      const from = supabaseAdmin.from as unknown as (name: string) => {
        select: (
          columns: string,
          options: { count: "exact"; head: true },
        ) => {
          eq: (
            column: string,
            value: string,
          ) => {
            eq: (
              column: string,
              value: string,
            ) => {
              is: (column: string, value: null) => Promise<{ count: number | null }>;
            };
          };
        };
      };
      const { count } = await from("life_tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("day", today)
        .is("done_at", null);
      return count ?? 0;
    } catch {
      return 0;
    }
  };

  // Students are prepared a few at a time, so the run stays short as the
  // class grows.
  await forEachLimited(profiles ?? [], 6, async (p) => {
    if (kind === "weekly") {
      const count = { count: "exact" as const, head: true };
      const [activities, lessons, words, reviewed] = await Promise.all([
        supabaseAdmin
          .from("activities")
          .select("duration_minutes")
          .eq("user_id", p.id)
          .gte("created_at", weekStart),
        supabaseAdmin
          .from("user_lessons")
          .select("id", count)
          .eq("user_id", p.id)
          .gte("completed_at", weekStart),
        supabaseAdmin
          .from("user_vocabulary")
          .select("id", count)
          .eq("user_id", p.id)
          .gte("created_at", weekStart),
        supabaseAdmin
          .from("learning_errors")
          .select("id", count)
          .eq("user_id", p.id)
          .gte("last_reviewed_at", weekStart),
      ]);
      const rows = activities.data ?? [];
      const message = weeklyReportMessage({
        minutes: rows.reduce((sum, row) => sum + (row.duration_minutes ?? 0), 0),
        activities: rows.length,
        lessons: lessons.count ?? 0,
        words: words.count ?? 0,
        mistakesReviewed: reviewed.count ?? 0,
        streakDays: p.streak_days ?? 0,
        league: p.league_opt_in ? (leagueByUser.get(p.id) ?? null) : null,
      });
      if (p.last_activity_date !== today) {
        message.body = `${message.body} Ainda dá tempo de cumprir a meta de hoje!`.slice(0, 280);
      }
      messages.set(p.id, message);
      return;
    }
    if (kind === "reminder") {
      // last_activity_date is set only when the day's goal is met (credit_study_day).
      const tasksOpen = await openLifeTasks(p.id);
      if (p.last_activity_date === today) {
        // The study day is done, but the day's Life+ AI tasks are still open.
        if (tasksOpen > 0) messages.set(p.id, lifeTasksReminder(tasksOpen));
        return;
      }
      const [due, task, readingDone, stepsOpen] = await Promise.all([
        dueReviews(p.id),
        planTask(p.id),
        readingDoneToday(p.id),
        openGoalSteps(p.id),
      ]);
      const reminder = studyReminder(due, task);
      // The daily reading is also reminded (user request, 2026-10-23).
      if (!readingDone) {
        reminder.body = `${reminder.body} ${READING_REMINDER_LINE_PT}`.slice(0, 280);
      }
      // Goal steps also close the study day (user request, 2026-10-23).
      if (stepsOpen > 0) {
        reminder.body = `${reminder.body} ${goalStepsLinePt(stepsOpen)}`.slice(0, 280);
      }
      if (tasksOpen > 0) {
        reminder.body = `${reminder.body} ${lifeTasksLinePt(tasksOpen)}.`.slice(0, 280);
      }
      messages.set(p.id, reminder);
      return;
    }
    // Black Friday's first and last mornings: free students hear the offer
    // instead of the word of the day (owner decision, 2026-10-24).
    const blackFriday = profileIsPremium(p) ? null : blackFridayPush(today);
    if (blackFriday) {
      messages.set(p.id, blackFriday);
      return;
    }
    const level = (p.level ?? "a1").toLowerCase();
    // The morning after the Final Test opens (21 of the 30 core lessons done
    // in the last 24 h), the word of the day gives way to that news, once
    // (user request, 2026-10-23).
    const unlocked = await finalTestJustUnlocked(p.id, level);
    if (unlocked) {
      messages.set(p.id, finalTestUnlockedPush(level, unlocked.required));
      return;
    }
    const [{ data: bank }, { data: known }, due, task, tasksOpen] = await Promise.all([
      supabaseAdmin
        .from("vocabulary")
        .select("id, word, translation, meaning")
        .eq("level", level)
        .limit(500),
      supabaseAdmin.from("user_vocabulary").select("word_id").eq("user_id", p.id),
      dueReviews(p.id),
      planTask(p.id),
      openLifeTasks(p.id),
    ]);
    const knownIds = new Set((known ?? []).map((k) => k.word_id));
    const seen = new Set<string>();
    const fresh = (bank ?? []).filter((w) => {
      const key = w.word.toLowerCase();
      if (knownIds.has(w.id) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const pool = fresh.length ? fresh : (FALLBACK_WORDS[level] ?? FALLBACK_WORDS["a1"]!);
    const w = pool[hashIndex(`${p.id}:${today}`, pool.length)]!;
    // Monday: students in the league also hear that the ranking restarted.
    const leagueLine = p.league_opt_in && isLeagueResetDay() ? ` · ${LEAGUE_RESET_LINE}` : "";
    const tasksLine = tasksOpen > 0 ? ` · ${lifeTasksLinePt(tasksOpen)}` : "";
    messages.set(p.id, {
      title: `Palavra do dia · ${w.word}`,
      body: wordOfDayBody(
        `${w.translation} — ${w.meaning}`,
        due,
        `${tasksLine}${leagueLine}`,
        task,
      ),
      path: "/vocabulary",
    });
  });

  // Launch campaign journey: in the evening run, a student in the 10 free
  // Premium days (or the soft-cut day 11) gets the day's journey message
  // instead of the reminder or weekly report, studied today or not.
  if (kind !== "word") {
    try {
      const { loadJourneyStates } = await import("@/lib/premiumJourney.server");
      const { fillJourney, journeyMessage } = await import("@/lib/campaignJourney");
      const { uiPt } = await import("@/lib/uiDictionary");
      const states = await loadJourneyStates(supabaseAdmin, userIds);
      for (const [userId, state] of states) {
        const message = journeyMessage(state.day, state.conversations);
        if (!message) continue;
        messages.set(userId, {
          title: uiPt[message.title] ?? message.title,
          body: fillJourney(uiPt[message.body] ?? message.body, state.conversations),
          path: message.to,
        });
      }
    } catch (error) {
      console.error("daily-push: campaign journey skipped", error);
    }
  }

  let sent = 0;
  const stale: string[] = [];
  await forEachLimited(tokens ?? [], 6, async (t) => {
    const msg = messages.get(t.user_id);
    if (!msg) return;
    report.devices += 1;
    const result = await sendFcm(
      credentials,
      t.token,
      { ...msg, tag: `evoluir-daily-${kind}` },
      "daily-push FCM",
    );
    if (result.ok) sent += 1;
    else if (result.stale) stale.push(t.token);
    else report.failed += 1;
  });
  report.sent = sent;
  report.removed = stale.length;
  if (stale.length) await supabaseAdmin.from("push_tokens").delete().in("token", stale);

  console.info(`daily-push ${kind}: sent ${sent}, removed ${stale.length}`);
  return Response.json({ kind, sent, removed: stale.length });
}
