/**
 * Curriculum lesson audio: each lesson opens with an original dialogue between
 * EVO and her co-host LEO instead of a YouTube video. Review I and Review II
 * keep their unit-review scripts; other lessons use their own objective and
 * topic. The script is shared per curriculum lesson in lesson_content_templates,
 * and each line's speech audio is cached for reuse. Pure prompt construction is tested.
 */
import { z } from "zod";

import { getCurriculum, type CurriculumLesson } from "./curriculum";

/** EVO speaks in her usual voice; LEO, the co-host, in a second one. */
export const PODCAST_SPEAKERS = {
  evo: { name: "EVO", voice: "evo" },
  leo: { name: "LEO", voice: "host" },
} as const;

export type PodcastSpeaker = keyof typeof PODCAST_SPEAKERS;

/** Each line is spoken in one audio request (the voice route takes 500 characters). */
export const PODCAST_LINE_MAX = 420;

/**
 * Length by level (owner request, 2026-10-30): about two minutes at A1-A2,
 * where a longer episode loses a beginner's attention, and three to four from
 * B1. The schema accepts the shorter one; each prompt asks for its own.
 */
export function podcastLength(level: string) {
  const beginner = ["a1", "a2"].includes(level.toLowerCase());
  return beginner ? { lines: "16 to 22", words: 250 } : { lines: "30 to 36", words: 500 };
}
/** Beginner episodes may be concise while retaining the complete teaching arc. */
export function podcastMinimumWords(level: string) {
  return ["a1", "a2"].includes(level.toLowerCase()) ? 180 : 220;
}

/** The line where the listener answers out loud: marked, or said in words (older scripts). */
export function isChallengeLine(line: { text: string; mark?: string | undefined }) {
  return line.mark === "challenge" || /\bpause and (answer|say|try)\b/i.test(line.text);
}

/** Time to repeat a line out loud in shadowing mode: about half a second a word. */
export function shadowPauseMs(text: string) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.min(9_000, Math.max(1_800, words * 450));
}

/**
 * What the player does after a line: stop on the challenge for "Your turn"
 * (owner request, 2026-10-30: the model answer used to follow at once), pause
 * for the listener to repeat in "Repeat after" mode, or go on. The last line
 * never waits: there is nothing after it.
 */
export function afterPodcastLine(
  line: { text: string; mark?: string | undefined },
  hasNext: boolean,
  shadow: boolean,
): { kind: "turn" } | { kind: "pause"; ms: number } | { kind: "next" } {
  if (!hasNext) return { kind: "next" };
  if (isChallengeLine(line)) return { kind: "turn" };
  if (shadow) return { kind: "pause", ms: shadowPauseMs(line.text) };
  return { kind: "next" };
}

/**
 * Whether a line's text is on screen (owner decision, 2026-12-11: a listening
 * exercise shows no transcript by default, and the quick challenge never shows
 * its answer before the student's try). Hidden until the listener asks for the
 * transcript; even then, the line right after a challenge (the model answer)
 * stays hidden until playback has passed the challenge or the audio was heard
 * to the end.
 */
/**
 * Lesson-audio completion counts lines actually heard (or read after a real
 * audio failure), never the position reached (owner test, 2026-12-16: tapping
 * only the last line marked "Listen to the lesson audio" done and unlocked
 * the transcript and the quiz in all six accounts). Skipping ahead plays from
 * there, but the lines jumped over stay unheard until they are played.
 */
export function podcastHeardPercent(heardCount: number, total: number): number {
  if (total <= 0) return 0;
  const heard = Math.min(Math.max(heardCount, 0), total);
  if (heard >= total) return 100;
  // Quarters, as before, so saved progress is not written per line; 100 is
  // reserved for every line heard.
  return Math.floor((heard / total) * 4) * 25;
}

/** The first line not heard yet, where Play resumes; -1 when all were heard. */
export function firstUnheardLine(heard: ReadonlySet<number>, total: number): number {
  for (let index = 0; index < total; index += 1) {
    if (!heard.has(index)) return index;
  }
  return -1;
}

export function transcriptLineVisible(input: {
  shown: boolean;
  lines: readonly { text: string; mark?: string | undefined }[];
  index: number;
  current: number;
  finished: boolean;
  /** Lines actually heard: a line jumped over keeps its text hidden. */
  heard?: ReadonlySet<number>;
}): boolean {
  if (!input.shown) return false;
  if (input.heard && !input.finished && !input.heard.has(input.index)) return false;
  const previous = input.lines[input.index - 1];
  if (!previous || !isChallengeLine(previous) || input.finished) return true;
  return input.current > input.index - 1;
}

const lineSchema = z.object({
  speaker: z.enum(["evo", "leo"]),
  text: z.string().trim().min(1).max(PODCAST_LINE_MAX),
  pt: z.string().trim().min(1).max(700),
  /**
   * The teaching moments, so the player can mark them (owner request,
   * 2026-10-30): LEO's common mistake, EVO's correction and the challenge line
   * where the listener answers out loud. Absent on ordinary lines.
   */
  mark: z.enum(["mistake", "correction", "challenge"]).optional().catch(undefined),
});

export function podcastSchemaForLevel(level: string) {
  const minimumWords = podcastMinimumWords(level);
  return z.object({
    title: z.string().trim().min(3).max(120),
    lines: z
      .array(lineSchema)
      .min(12)
      .max(36)
      .refine(
        (lines) =>
          lines.reduce(
            (total, line) => total + line.text.trim().split(/\s+/).filter(Boolean).length,
            0,
          ) >= minimumWords,
        `The dialogue must contain at least ${minimumWords} spoken words.`,
      ),
  });
}

/** Default schema retained for callers without a curriculum level. */
export const podcastSchema = podcastSchemaForLevel("b1");

export type ReviewPodcast = z.infer<typeof podcastSchema>;
export type PodcastLine = ReviewPodcast["lines"][number];

/** Audio is the learner-facing media experience in Phase 1 for every non-final lesson. */
export function hasReviewPodcast(plan: CurriculumLesson | null | undefined): boolean {
  return !!plan && plan.reviewUnits.length > 0 && !plan.isReviewTest;
}

/** Phase 1: every non-final lesson gets a lesson-specific EVO + LEO dialogue. */
export function hasLessonPodcast(plan: CurriculumLesson | null | undefined): boolean {
  if (!plan || plan.isReviewTest) return false;
  return true;
}

/** How the conversation sounds at each level. */
const LEVEL_STYLE: Record<string, string> = {
  a1: "Beginner-friendly, simple sentences averaging 13-15 spoken words per turn, using common words and the present simple. A turn may contain two short, connected sentences. Leo asks simple questions; EVO answers with one clear example each time.",
  a2: "Simple, level-appropriate sentences averaging 13-15 spoken words per turn, using familiar vocabulary and the past simple or going to where relevant. A turn may contain two short, connected sentences. Leo is an elementary learner; EVO explains with clear examples.",
  b1: "Natural, friendly sentences (10-16 words), everyday connectors. Leo shares opinions and small mistakes; EVO corrects them kindly with examples.",
  b2: "Natural conversation with some nuance (12-20 words), phrasal verbs and collocations from the units. Leo pushes back a little; EVO explains the difference between similar forms.",
  c1: "Fluent, idiomatic conversation (15-25 words) with precise vocabulary and register from the units. Both hosts discuss subtle points and give contrasting examples.",
  c2: "Sophisticated, natural conversation (15-28 words) with nuance, irony and idiom where the units allow. Both hosts analyse fine distinctions of meaning and register.",
};

/** The units under review, as in the review lesson's own prompt. */
export function reviewOutline(plan: CurriculumLesson): string {
  return getCurriculum(plan.level)
    .filter((lesson) => plan.reviewUnits.includes(lesson.unit) && lesson.unit <= 5)
    .map((lesson) => `- ${lesson.unitTitle} · ${lesson.title}: ${lesson.objective}`)
    .join("\n");
}

/** The request for one review lesson's script (deterministic, so it is shared). */
export function reviewPodcastMessages(plan: CurriculumLesson) {
  const level = plan.level.toLowerCase();
  const style = LEVEL_STYLE[level] ?? LEVEL_STYLE["b1"]!;
  const length = podcastLength(level);
  return [
    {
      role: "system" as const,
      content:
        "You write short review podcasts for Evoluir+, an English course for Brazilian learners. " +
        "The podcast is a warm, lively conversation between two hosts: EVO, the course's AI English mentor (female), " +
        "and Leo, her co-host (male), who speaks like a learner at the same level. Both are presented as hosts of the show; " +
        "never invent personal lives, places or memories for them. " +
        `Level: CEFR ${plan.level.toUpperCase()}. Style: ${style} ` +
        "Structure: 1) EVO welcomes the listener and says which units they will review; " +
        "2) the main grammar points of those units, each with one or two example sentences; " +
        "3) the most useful vocabulary and expressions, used in sentences; " +
        "4) one common mistake Brazilian learners make with this content, said wrong by Leo and corrected by EVO; " +
        "5) a quick challenge: EVO asks the listener a question, says 'Pause and answer out loud', then gives a model answer; " +
        "6) a short goodbye that invites the listener to the lesson's quiz. " +
        "Only review what the outline covers: no new grammar. Alternate the speakers naturally, EVO speaks first. " +
        `Write ${length.lines} lines and at least ${length.words} spoken English words in total. Aim for 13-17 spoken words per line and verify the total reaches ${length.words} before returning JSON; keep sentences simple and level-appropriate. Each line must be at most 60 words and ${PODCAST_LINE_MAX} characters, plain spoken English with no stage directions, emojis or markdown. ` +
        "For every line add 'pt', a natural Brazilian Portuguese translation. " +
        'Reply with JSON only: {"title": "...", "lines": [{"speaker": "evo" | "leo", "text": "...", "pt": "..."}]}',
    },
    {
      role: "user" as const,
      content: `Review lesson: ${plan.title}
Objective: ${plan.objective}
CEFR level: ${plan.level.toUpperCase()}
Units under review:
${reviewOutline(plan)}`,
    },
  ];
}

/** A lesson-specific dialogue; review lessons keep their existing, detailed script. */
export function lessonPodcastMessages(plan: CurriculumLesson) {
  if (plan.reviewUnits.length > 0) return reviewPodcastMessages(plan);

  const level = plan.level.toLowerCase();
  const style = LEVEL_STYLE[level] ?? LEVEL_STYLE["b1"]!;
  const length = podcastLength(level);
  const unitOutline = getCurriculum(plan.level)
    .filter((lesson) => lesson.unit === plan.unit && lesson.reviewUnits.length === 0)
    .map((lesson) => `- ${lesson.title} (${lesson.skill}): ${lesson.objective}`)
    .join("\n");

  return [
    {
      role: "system" as const,
      content:
        "You write original audio dialogues for Evoluir+, an English course for Brazilian learners. " +
        "The episode is a warm, lively conversation between EVO, the course's AI English mentor (female), " +
        "and LEO, her co-host (male), who speaks like a learner at the same level. Both have distinct voices; " +
        "never invent personal lives, places or memories for them. " +
        `Level: CEFR ${plan.level.toUpperCase()}. Style: ${style} ` +
        `Target skill: ${plan.skill}. Lesson title: ${plan.title}. Objective: ${plan.objective}. ` +
        "Focus on this lesson's topic and objective. Use examples that teach the objective naturally in conversation; " +
        "do not drift into unrelated topics or teach grammar above the stated CEFR level. " +
        "Make this sound like a real, relaxed conversation, not a lesson script being read aloud. Every reply must connect to the previous line: react to what the other person just said, ask a natural follow-up, or build on an example. " +
        "Use contractions and everyday spoken English where appropriate; vary sentence length and rhythm. Keep turns concise, avoid long mini-lectures, lists, repeated definitions, stiff transitions, and saying the same point twice. " +
        "Let EVO and LEO show curiosity, warmth, light humour where natural, and a distinct personality without forced jokes. Use smooth transitions and callbacks to examples already mentioned. " +
        "Conversation arc: EVO opens briefly with the topic; LEO responds with a believable question or observation; they explore examples together; LEO makes one common, level-appropriate mistake and EVO corrects it kindly in context; they recap naturally and give the listener a short speaking challenge with a model answer; they close warmly and briefly. " +
        "Alternate speakers naturally, with no abrupt topic changes. EVO speaks first. Do not make every turn a question-answer pair or have either speaker narrate the structure of the episode. " +
        `Write ${length.lines} lines and at least ${length.words} spoken English words in total. Aim for 13-17 spoken words per line and verify the total reaches ${length.words} before returning JSON; keep sentences simple and level-appropriate. Each line must be at most 60 words and ${PODCAST_LINE_MAX} characters, plain spoken English with no stage directions, emojis or markdown. ` +
        "In the challenge, EVO asks the listener one question and says 'Pause and answer out loud.' in that same line; the next line is EVO's short model answer. " +
        "For every line add 'pt', a natural Brazilian Portuguese translation. " +
        "Mark the teaching moments with 'mark': \"mistake\" on LEO's line with the common mistake, \"correction\" on EVO's line that corrects it, and \"challenge\" on the challenge line; leave 'mark' out of every other line. " +
        'Reply with JSON only: {"title": "...", "lines": [{"speaker": "evo" | "leo", "text": "...", "pt": "...", "mark"?: "mistake" | "correction" | "challenge"}]}',
    },
    {
      role: "user" as const,
      content: `Lesson: ${plan.title}
Unit: ${plan.unitTitle}
Level: ${plan.level.toUpperCase()}
Skill: ${plan.skill}
Objective: ${plan.objective}
Other lessons in this unit for context only:
${unitOutline}`,
    },
  ];
}

/** The script inside an AI reply (JSON, possibly wrapped in text or a code fence). */
function extractPodcastJson(raw: string): string | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  return start < 0 || end <= start ? null : raw.slice(start, end + 1);
}

export function parseReviewPodcast(raw: string, level = "b1"): ReviewPodcast | null {
  const json = extractPodcastJson(raw);
  if (!json) return null;
  try {
    const parsed = podcastSchemaForLevel(level).safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type PodcastValidationDiagnostic = {
  reason:
    | "no_json_object"
    | "invalid_json"
    | "insufficient_spoken_words"
    | "schema_validation_failed"
    | "valid";
  lineCount: number | null;
  spokenWordCount: number | null;
  validationIssues: Array<{ path: string; code: string }>;
};

/**
 * Safe failure diagnostics for server logs. Never returns dialogue, translations,
 * titles, raw model output, or Zod messages that could contain submitted values.
 */
export function diagnoseReviewPodcast(raw: string, level = "b1"): PodcastValidationDiagnostic {
  const json = extractPodcastJson(raw);
  if (!json) {
    return {
      reason: "no_json_object",
      lineCount: null,
      spokenWordCount: null,
      validationIssues: [],
    };
  }

  let candidate: unknown;
  try {
    candidate = JSON.parse(json);
  } catch {
    return {
      reason: "invalid_json",
      lineCount: null,
      spokenWordCount: null,
      validationIssues: [],
    };
  }

  const record =
    candidate !== null && typeof candidate === "object"
      ? (candidate as Record<string, unknown>)
      : null;
  const lines = Array.isArray(record?.["lines"]) ? record["lines"] : null;
  const lineCount = lines?.length ?? null;
  const spokenWordCount = lines
    ? lines.reduce((total, line) => {
        if (line === null || typeof line !== "object") return total;
        const text = (line as Record<string, unknown>)["text"];
        return typeof text === "string"
          ? total + text.trim().split(/\s+/).filter(Boolean).length
          : total;
      }, 0)
    : null;

  const parsed = podcastSchemaForLevel(level).safeParse(candidate);
  if (parsed.success) {
    return {
      reason: "valid",
      lineCount,
      spokenWordCount,
      validationIssues: [],
    };
  }

  const validationIssues = parsed.error.issues.map((issue) => ({
    path: issue.path.length ? issue.path.join(".") : "(root)",
    // Keep diagnostics stable across Zod v3/v4 enum issue naming.
    code:
      issue.code === "invalid_value" && issue.path[issue.path.length - 1] === "speaker"
        ? "invalid_enum_value"
        : issue.code,
  }));
  const insufficientWords =
    lineCount !== null &&
    lineCount >= 12 &&
    lineCount <= 36 &&
    parsed.error.issues.some(
      (issue) => issue.code === "custom" && issue.path.join(".") === "lines",
    );

  return {
    reason: insufficientWords ? "insufficient_spoken_words" : "schema_validation_failed",
    lineCount,
    spokenWordCount,
    validationIssues,
  };
}
