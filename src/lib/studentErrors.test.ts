import { describe, expect, it } from "vitest";

import {
  areaForScreen,
  cleanStudentError,
  createReportThrottle,
  errorScreen,
  groupStudentErrors,
  REPORTS_PER_MINUTE,
  REPORT_REPEAT_MS,
  voiceLimitBreakdown,
  voiceLimitByDay,
  VOICE_RATE_LIMIT_CODE,
  VOICE_RATE_LIMIT_RECOVERED_CODE,
  type StudentErrorRow,
} from "./studentErrors";
import {
  voiceBusyMessage,
  voiceBusyWaitSeconds,
  voiceLimitPauseMs,
  voiceLimitRetryWaitMs,
} from "./voiceBusy";

const row = (over: Partial<StudentErrorRow>): StudentErrorRow => ({
  createdAt: "2026-12-11T12:00:00.000Z",
  userId: "u1",
  student: "Muse",
  level: "b1",
  plan: "premium",
  area: "Voz",
  screen: "/listening",
  action: "Gerar áudio da voz",
  cause: "Audio failed (503).",
  status: 503,
  code: null,
  ...over,
});

describe("student error records", () => {
  it("groups a screen without its ids", () => {
    expect(errorScreen("/learning/3f2b8c1e-1111-2222-3333-444455556666?tab=quiz")).toBe(
      "/learning/:id",
    );
    expect(errorScreen("/vocabulary")).toBe("/vocabulary");
  });

  it("names the area from the screen when the code did not", () => {
    expect(areaForScreen("/teacher")).toBe("Professor de IA");
    expect(areaForScreen("/coach")).toBe("Fala com IA");
    expect(areaForScreen("/call")).toBe("Fala com IA");
    expect(areaForScreen("/vocabulary")).toBe("Vocabulário");
    expect(areaForScreen("/learning/:id")).toBe("Progresso");
    expect(areaForScreen("/premium")).toBe("Outros");
  });

  it("never stores an email, an id or a token", () => {
    const record = cleanStudentError(
      {
        action: "Salvar",
        cause:
          "Failed for aluno@example.com (3f2b8c1e-1111-2222-3333-444455556666) Bearer abcdefghijklmnopqrstuvwxyz0123456789ABCD",
      },
      "/writing",
    );
    expect(record.cause).not.toContain("aluno@example.com");
    expect(record.cause).not.toContain("3f2b8c1e");
    expect(record.cause).not.toContain("abcdefghijklmnopqrstuvwxyz0123456789ABCD");
    expect(record.area).toBe("Progresso");
  });

  it("sends the same failure once in the repeat window and caps a burst", () => {
    const allow = createReportThrottle();
    expect(allow("a", 0)).toBe(true);
    expect(allow("a", REPORT_REPEAT_MS - 1)).toBe(false);
    expect(allow("a", REPORT_REPEAT_MS)).toBe(true);
    const burst = createReportThrottle();
    const sent = Array.from({ length: 30 }, (_, index) => burst(`k${index}`, 1_000)).filter(
      Boolean,
    );
    expect(sent).toHaveLength(REPORTS_PER_MINUTE);
    expect(burst("later", 62_000)).toBe(true);
  });

  it("shows what repeats by screen and level, most frequent first", () => {
    const groups = groupStudentErrors([
      row({}),
      row({ userId: "u2", createdAt: "2026-12-11T13:00:00.000Z" }),
      row({ userId: "u2" }),
      row({ level: "c1", screen: "/coach", area: "Fala com IA" }),
    ]);
    expect(groups[0]).toMatchObject({
      screen: "/listening",
      level: "b1",
      count: 3,
      students: 2,
      repeated: true,
      lastAt: "2026-12-11T13:00:00.000Z",
    });
    expect(groups[1]).toMatchObject({ screen: "/coach", level: "c1", count: 1, repeated: false });
  });

  it("counts the voice limit by São Paulo day", () => {
    const days = voiceLimitByDay([
      row({ code: VOICE_RATE_LIMIT_CODE, createdAt: "2026-12-11T02:30:00.000Z" }),
      row({ code: VOICE_RATE_LIMIT_CODE, createdAt: "2026-12-11T15:00:00.000Z" }),
      row({ code: VOICE_RATE_LIMIT_RECOVERED_CODE, createdAt: "2026-12-11T16:00:00.000Z" }),
      row({ code: null }),
    ]);
    expect(days).toEqual([
      { day: "2026-12-11", count: 1, recovered: 1 },
      { day: "2026-12-10", count: 1, recovered: 0 },
    ]);
  });

  it("breaks the voice limit down by screen, level and plan", () => {
    const groups = voiceLimitBreakdown([
      row({ code: VOICE_RATE_LIMIT_CODE, screen: "/learning/review", level: "b2", plan: "free" }),
      row({
        code: VOICE_RATE_LIMIT_RECOVERED_CODE,
        screen: "/learning/review",
        level: "b2",
        plan: "free",
      }),
      row({ code: VOICE_RATE_LIMIT_RECOVERED_CODE }),
      row({ code: null }),
    ]);
    expect(groups).toEqual([
      { screen: "/learning/review", level: "B2", plan: "free", count: 1, recovered: 1 },
      { screen: "/listening", level: "B1", plan: "premium", count: 0, recovered: 1 },
    ]);
  });
});

describe("voice limit retry", () => {
  it("asks again after a short wait, never longer than 5 seconds", () => {
    expect(voiceLimitRetryWaitMs(0)).toBe(4_000);
    expect(voiceLimitRetryWaitMs(Number.NaN)).toBe(4_000);
    expect(voiceLimitRetryWaitMs(1)).toBe(2_000);
    expect(voiceLimitRetryWaitMs(3)).toBe(3_000);
    expect(voiceLimitRetryWaitMs(60)).toBe(5_000);
  });

  it("pauses new audio for at most a minute once the retry is refused too", () => {
    expect(voiceLimitPauseMs(0)).toBe(60_000);
    expect(voiceLimitPauseMs(20)).toBe(20_000);
    expect(voiceLimitPauseMs(300)).toBe(60_000);
  });
});

describe("voice busy notice", () => {
  it("rounds the wait up to 5 seconds, between 5 and 60", () => {
    expect(voiceBusyWaitSeconds(42_000, 0)).toBe(45);
    expect(voiceBusyWaitSeconds(1_000, 0)).toBe(5);
    expect(voiceBusyWaitSeconds(600_000, 0)).toBe(60);
  });

  it("says in Portuguese how long to wait and offers the text", () => {
    const message = voiceBusyMessage(45, "pt");
    expect(message).toContain("cerca de 45 segundos");
    expect(message).toContain("leia o texto");
    expect(voiceBusyMessage(45, "en")).toContain("about 45 seconds");
  });
});
