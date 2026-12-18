/**
 * Lesson content generation shared by the curriculum server functions: the AI
 * call, video choice, quiz/flashcard schemas with item-by-item salvage, and
 * writeLesson, which stores a generated lesson.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";
import { getCurriculum, type CurriculumLesson } from "@/lib/curriculum";
import { flashcardCount, listenCardCount, quizQuestionCount } from "@/lib/lessonPlanSizing";
import { flashcardCoherent } from "@/lib/flashcards";
import { lessonContentCoherent } from "@/lib/lessonCoherence";
import { resolveQuizEvidenceSkill, type QuizEvidenceSkill } from "@/lib/pedagogy/quizSkill";
import { fixGrammarTerms } from "@/lib/quizText";

import { callGateway } from "./ai-gateway.server";
import { hashAiRequest } from "./ai-usage.server";
import { canonicalVimeoUrl } from "./lessonVideoReport";
import { hasLessonPodcast } from "./reviewPodcast";

/** A lesson's video: its Vimeo link and length in seconds (0 when unknown). */
type LessonVideo = { url: string; seconds: number };

export async function callContentAi(
  messages: { role: "system" | "user" | "assistant"; content: string }[],
  userId: string,
  operation: "lesson_generation" | "quiz_generation",
  jsonMode = false,
): Promise<string> {
  return callGateway(messages, jsonMode, { userId, operation });
}

/** CEFR descriptors used to keep every generated lesson at the student's exact level. */
export const CEFR: Record<string, string> = {
  a1: "CEFR A1 (beginner): very simple everyday expressions, present simple, basic high-frequency words, short sentences, no idioms.",
  a2: "CEFR A2 (elementary): routine topics, past simple and 'going to', simple connectors, common everyday vocabulary.",
  b1: "CEFR B1 (intermediate): familiar topics, opinions and plans, present perfect, conditionals 0-1, common phrasal verbs.",
  b2: "CEFR B2 (upper-intermediate): abstract topics, argument and nuance, passive voice, conditionals 2-3, natural collocations and idioms.",
  c1: "CEFR C1 (advanced): complex ideas, implicit meaning, advanced idioms, register control, sophisticated linking.",
  c2: "CEFR C2 (proficient): precise, subtle and stylistic language, rare idioms, nuance of connotation and tone.",
};

const SKILL_BRIEF: Record<string, string> = {
  listening:
    "Focus on listening: the script must sound like natural spoken English with a short dialogue the student can shadow.",
  reading:
    "Focus on reading: the script must include a short text plus guidance on how to read it for gist and detail.",
  talking:
    "Focus on speaking: give model sentences, useful phrases and prompts the student can say out loud.",
  writing:
    "Focus on writing: give a model text, a simple structure and sentence patterns the student can copy.",
  vocabulary:
    "Focus on vocabulary: teach a clear word set with meaning, collocation and natural examples.",
  grammar:
    "Focus on grammar: explain the form, the meaning, the common Brazilian-learner mistake and how to fix it.",
};

/**
 * The video the owner approved for this lesson in Admin → Vídeos (migration
 * 0081), or null. Read with the service role; before 0081 is applied (no
 * table) or on any failure it answers null, so the search still runs.
 */
export async function approvedLessonVideo(key: string): Promise<LessonVideo | null> {
  try {
    const db = (await contentWriter()) as unknown as {
      from: (table: string) => {
        select: (columns: string) => {
          eq: (
            column: string,
            value: string,
          ) => {
            maybeSingle: () => Promise<{
              data: { video_url: string; video_seconds: number | null } | null;
              error: unknown;
            }>;
          };
        };
      };
    };
    const { data, error } = await db
      .from("lesson_videos")
      .select("video_url, video_seconds")
      .eq("curriculum_key", key)
      .maybeSingle();
    if (error || !data) return null;
    return { url: data.video_url, seconds: data.video_seconds ?? 0 };
  } catch {
    return null;
  }
}

/**
 * The video another student's copy of this lesson already found by search
 * (never a pool video), so a lesson is searched once (the YouTube Data API
 * allows about 100 searches a day) and its students share one video.
 */
async function foundLessonVideo(key: string): Promise<LessonVideo | null> {
  try {
    const { data } = await (
      await contentWriter()
    )
      .from("lessons")
      .select("video_url, video_duration_seconds")
      .eq("curriculum_key", key)
      .not("video_url", "is", null)
      .order("created_at", { ascending: false })
      .limit(20);
    const row = (data ?? []).find((item) => item.video_url && canonicalVimeoUrl(item.video_url));
    return row?.video_url ? { url: row.video_url, seconds: row.video_duration_seconds ?? 0 } : null;
  } catch {
    return null;
  }
}

/**
 * The owner's approved Vimeo video for this lesson, else the Vimeo video a
 * classmate's copy already shows; never a YouTube search or pool video (owner
 * decision, 2026-10-29: lesson videos are Vimeo only).
 */
async function pickVideo(plan: CurriculumLesson): Promise<LessonVideo | null> {
  // Curriculum lessons use the EVO + Leo audio instead of a video.
  if (hasLessonPodcast(plan)) return null;
  const approved = await approvedLessonVideo(plan.key);
  if (approved && canonicalVimeoUrl(approved.url)) return approved;
  return foundLessonVideo(plan.key);
}

export const quizItemSchema = z
  .object({
    question: z.string().trim().min(1).max(400),
    options: z.array(z.string().trim().min(1).max(240)).length(4),
    correct_answer: z.string().trim().min(1).max(240),
    explanation: z.string().trim().min(1).max(400).transform(fixGrammarTerms),
    pedagogical_skill: z.string().trim().max(40).optional(),
  })
  .strict()
  .refine(
    (item) => item.options.includes(item.correct_answer),
    "Correct answer must match an option",
  );

export type GeneratedQuizItem = z.infer<typeof quizItemSchema>;

/**
 * Lessons, quizzes and flashcards are written with the service role (security
 * audit, 2026-10-09): students only read them, so a student's own session can
 * never create a lesson or a quiz whose answers it chose (migration 0058 takes
 * those writes away from authenticated users). Every row still carries
 * created_by = the student it belongs to.
 */
export async function contentWriter() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/**
 * Persists generated quiz questions with a server-validated pedagogical skill.
 * The label produced during generation is only accepted when it is one of the
 * skills the evidence pipeline already supports. When it cannot be resolved the
 * failure is recorded through the existing observability mechanism instead of
 * assigning an arbitrary skill.
 */
export async function insertQuizQuestions(
  supabase: SupabaseClient<Database>,
  userId: string,
  lessonId: string,
  quiz: GeneratedQuizItem[],
  structuralDefault: QuizEvidenceSkill | null,
  sortOrderOffset = 0,
) {
  const rows = quiz.map((q, index) => ({
    lesson_id: lessonId,
    question: String(q.question).slice(0, 400),
    question_type: "multiple_choice",
    options: q.options as string[],
    correct_answer: String(q.correct_answer),
    explanation: fixGrammarTerms(String(q.explanation ?? "")).slice(0, 400),
    sort_order: sortOrderOffset + index,
    created_by: userId,
    pedagogical_skill: resolveQuizEvidenceSkill(q.pedagogical_skill, structuralDefault),
  }));

  const writer = await contentWriter();
  const { error: quizError } = await writer.from("quizzes").insert(rows);
  if (quizError) throw new Error(quizError.message);

  const unmapped = rows.filter((row) => row.pedagogical_skill === null).length;
  if (unmapped === 0) return;

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.rpc("record_pedagogical_failure", {
      p_user_id: userId,
      p_source_type: "quiz",
      p_source_id: lessonId,
      p_idempotency_key: `quiz_generation:${lessonId}`,
      p_stage: "source",
      p_error_code: "MISSING_PEDAGOGICAL_MAPPING",
      p_error_message: `${unmapped} generated Quiz question(s) lack a valid pedagogical mapping`,
      p_already_claimed: false,
    });
  } catch {
    console.error("Missing pedagogical mapping could not be recorded for lesson", lessonId);
  }
}

const flashcardSchema = z
  .object({
    word: z.string().trim().min(1).max(120),
    translation: z.string().max(200).default(""),
    definition: z.string().trim().min(1).max(300),
    pronunciation: z.string().max(120).default(""),
    example: z.string().trim().min(1).max(400),
    difficulty: z.enum(["easy", "medium", "hard"]),
    prompt: z.string().trim().min(1).max(240),
    answer: z.string().trim().min(1).max(500),
    card_type: z.enum(["listen", "question"]),
    listen_text: z.string().max(500),
  })
  .strict();

/**
 * The lesson shape the AI must return. The amount of flashcards and questions is
 * decided per lesson by `lessonPlanSizing`, so a simple lesson is not padded and
 * a dense one is fully covered.
 */
function generatedLessonSchema(cardTotal: number, listenTotal: number, quizTotal: number) {
  return z
    .object({
      summary: z.string().trim().min(1).max(3000),
      transcript: z.string().trim().min(1).max(15000),
      transcript_pt: z.string().max(15000),
      flashcards: z
        .array(flashcardSchema)
        .length(cardTotal)
        .refine(
          (cards) => cards.filter((card) => card.card_type === "listen").length === listenTotal,
          `Exactly ${listenTotal} listening cards are required`,
        ),
      quiz: z.array(quizItemSchema).length(quizTotal),
    })
    .strict();
}

const QUIZ_KEYS = ["question", "options", "correct_answer", "explanation", "pedagogical_skill"];
const CARD_KEYS = [
  "word",
  "translation",
  "definition",
  "pronunciation",
  "example",
  "difficulty",
  "prompt",
  "answer",
  "card_type",
  "listen_text",
];

function pickKeys(value: unknown, keys: string[]) {
  if (!value || typeof value !== "object") return value;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(keys.filter((k) => k in source).map((k) => [k, source[k]]));
}

/** Keeps the individually valid parts of a lesson reply that failed strict validation. */
function salvageLessonContent(value: unknown, cardTotal: number, quizTotal: number) {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const summary = text(source["summary"], 3000);
  const transcript = text(source["transcript"], 15000);
  if (!summary || !transcript) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  const quiz = list(source["quiz"])
    .map((item) => quizItemSchema.safeParse(pickKeys(item, QUIZ_KEYS)))
    .flatMap((r) => (r.success ? [r.data] : []))
    .slice(0, quizTotal);
  const flashcards = list(source["flashcards"])
    .map((item) => flashcardSchema.safeParse(pickKeys(item, CARD_KEYS)))
    .flatMap((r) => (r.success ? [r.data] : []))
    .slice(0, cardTotal);
  return {
    summary,
    transcript,
    transcript_pt: text(source["transcript_pt"], 15000),
    flashcards,
    quiz,
  };
}

export function jsonValue(raw: string): unknown {
  try {
    return JSON.parse(
      raw
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/, "")
        .trim(),
    ) as unknown;
  } catch {
    return null;
  }
}

/**
 * The exact request a path lesson is written from, shared by writeLesson and
 * the admin comparison (same prompt, only the Gemini speed differs).
 */
export function lessonGenerationRequest(plan: CurriculumLesson) {
  const descriptor = CEFR[plan.level] ?? CEFR["b1"]!;
  const reviewScope = plan.reviewUnits.length
    ? getCurriculum(plan.level)
        .filter((lesson) => plan.reviewUnits.includes(lesson.unit) && lesson.unit <= 5)
        .map((lesson) => `${lesson.unit}.${lesson.position} ${lesson.title}: ${lesson.objective}`)
        .join("\n")
    : "";
  const quizTotal = quizQuestionCount(plan);
  const cardTotal = flashcardCount(plan);
  const listenTotal = listenCardCount(cardTotal);
  const questionCards = cardTotal - listenTotal;
  const reviewInstructions = plan.isReviewTest
    ? `This is the optional Unit 6 review Test. Build its summary and all ${quizTotal} quiz questions from the supplied Units 1-5 course outline. Cover all five units fairly. Do not introduce new material. The test does not determine CEFR promotion.`
    : plan.reviewUnits.length
      ? `This is a consolidation lesson. Summarize and practise only Units ${plan.reviewUnits.join(" and ")} from the supplied course outline. Connect their main grammar, vocabulary and communication skills without introducing new material.`
      : "";
  // Business English track (businessCourse.ts): same format, work context.
  const businessInstructions =
    plan.category === "business"
      ? "This lesson belongs to a Business English track for working adults: every example, dialogue, flashcard and quiz sentence takes place at work (meetings, e-mails, presentations, interviews, clients), in a professional but natural register. The quiz tests the language point of this lesson (grammar, functional phrases or work vocabulary) in work sentences."
      : "";

  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    {
      role: "system",
      content:
        `You are a CELTA English teacher writing lesson ${plan.position} of ${plan.unitTitle} in a structured ${plan.level.toUpperCase()} course for a Brazilian learner. ` +
        `${descriptor} ` +
        `${SKILL_BRIEF[plan.skill] ?? ""} ` +
        `${reviewInstructions} ` +
        // Empty for path lessons, so their prompt (and shared copy) is unchanged.
        (businessInstructions ? `${businessInstructions} ` : "") +
        `Keep EVERY part of the lesson inside ${plan.level.toUpperCase()}: grammar, vocabulary, sentence length and idioms must match this level exactly. ` +
        'Reply with strict JSON: {"summary":"120-180 words explaining the language point with clear examples, in simple English",' +
        '"transcript":"a 450-600 word mini-lesson script in English, written in short paragraphs separated by blank lines",' +
        '"transcript_pt":"a faithful Brazilian Portuguese translation of the script, same paragraph structure",' +
        '"flashcards":[{"card_type":"listen|question","prompt":"front of card, uppercase English instruction or question","answer":"back of card, short English answer","listen_text":"English sentence to hear only on the answer side; empty for non-listen cards","word":"short label from the lesson","definition":"short English-only definition or explanation, no Portuguese","pronunciation":"simple phonetic hint","example":"natural English sentence from or based on this lesson","difficulty":"easy|medium|hard"}],' +
        '"quiz":[{"question":"","options":["4 options"],"correct_answer":"exactly one of the options","explanation":"one short sentence","pedagogical_skill":"grammar or vocabulary - grammar when the item tests form, structure, tense or word order; vocabulary when it tests word choice, collocation, linking expressions or register"}]}. ' +
        `Give exactly ${cardTotal} flashcards and ${quizTotal} quiz questions. ` +
        `Exactly ${listenTotal} flashcards must have card_type 'listen'. For these, the prompt must be a listening question or repeat instruction, the answer must reveal the sentence or phrase, and listen_text must contain that same English audio sentence. ` +
        `The other ${questionCards} flashcards must have card_type 'question'. Randomly vary them between grammar use, meaning, key expressions, sentence completion, and real-life situations from the lesson, without repeating the same format. ` +
        "The flashcards must train recognition and recall of the lesson vocabulary and key expressions; they must NOT repeat the quiz questions or test the same items in the same way. " +
        "Every flashcard must use content from THIS lesson transcript, and every flashcard field must be in English only - never Portuguese, never a translation. " +
        "Every flashcard answer, definition and example must be SHORT: one brief sentence or phrase, maximum 15 words. " +
        `${plan.reviewUnits.length ? "Every quiz question must review content from the supplied previous-unit outline, with balanced grammar, vocabulary and usage." : plan.category === "business" ? "EVERY quiz question must test the language point of this lesson in a work sentence." : "EVERY quiz question must test ONLY the grammar point of this lesson (form, structure, tense, word order, correct usage)."} ` +
        "The quiz must check understanding and use, not memorisation: move from recognising the form to applying it in a new sentence, and vary the structure of the questions. " +
        "Never ask about a dialogue, a video, a story, a character, a speaker or anything the student had to watch, listen to or read. " +
        "Each question must be self-contained: a sentence to complete or correct, or a direct grammar rule question.",
    },
    {
      role: "user",
      content: `Lesson title: ${plan.title}\nObjective: ${plan.objective}\nMain skill: ${plan.skill}\nCEFR level: ${plan.level.toUpperCase()}\nUnit: ${plan.unitTitle}${reviewScope ? `\nPrevious-unit course outline:\n${reviewScope}` : ""}`,
    },
  ];
  return { messages, cardTotal, listenTotal, quizTotal, questionCards };
}

/**
 * How a model reply would fare as lesson content: strict validation, and what
 * the item-by-item salvage would keep. Read-only (nothing is saved).
 */
export function checkLessonContent(raw: string, plan: CurriculumLesson) {
  const { cardTotal, listenTotal, quizTotal } = lessonGenerationRequest(plan);
  const value = jsonValue(raw);
  const strict = generatedLessonSchema(cardTotal, listenTotal, quizTotal).safeParse(value);
  const salvaged = strict.success ? null : salvageLessonContent(value, cardTotal, quizTotal);
  return {
    strictValid: strict.success,
    issues: strict.success ? [] : strict.error.issues.slice(0, 5).map((issue) => issue.message),
    expected: { flashcards: cardTotal, quiz: quizTotal },
    salvaged: salvaged
      ? { flashcards: salvaged.flashcards?.length ?? 0, quiz: salvaged.quiz?.length ?? 0 }
      : null,
  };
}

type LessonContent = z.infer<ReturnType<typeof generatedLessonSchema>>;

/** Review lessons cover whole units; their title is not a topic to match. */
function coherentForPlan(
  plan: CurriculumLesson,
  content: { summary?: string | null; transcript?: string | null },
) {
  return plan.reviewUnits.length > 0 || lessonContentCoherent(plan, content);
}

/**
 * The shared, validated content of one curriculum lesson (migration 0053):
 * written by the AI the first time any student of the level needs it, then
 * copied for everyone else with no AI call. Null when there is none yet or
 * the table is not there (migration not applied): the AI writes it as before.
 */
async function readLessonTemplate(plan: CurriculumLesson, promptHash: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("lesson_content_templates")
      .select("content")
      .eq("curriculum_key", plan.key)
      .eq("prompt_hash", promptHash)
      .maybeSingle();
    const { cardTotal, listenTotal, quizTotal } = lessonGenerationRequest(plan);
    const parsed = generatedLessonSchema(cardTotal, listenTotal, quizTotal).safeParse(
      (data as { content?: unknown } | null)?.content,
    );
    // A shared copy written about another topic (owner test, 2026-12-18) is
    // not served again: the lesson is written fresh and replaces it below.
    return parsed.success && coherentForPlan(plan, parsed.data) ? parsed.data : null;
  } catch {
    return null;
  }
}

async function saveLessonTemplate(
  plan: CurriculumLesson,
  promptHash: string,
  content: LessonContent,
) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("lesson_content_templates").upsert(
      { curriculum_key: plan.key, prompt_hash: promptHash, content },
      // No ignoreDuplicates: a coherent rewrite replaces an off-topic
      // shared copy instead of leaving it for the next student.
      { onConflict: "curriculum_key,prompt_hash" },
    );
  } catch {
    /* sharing is an optimisation: the student's own lesson is already saved */
  }
}

/**
 * The lesson's content: the shared copy when one exists, otherwise written by
 * the AI (no "thinking" step, which only added wait and cost to this
 * structured reply). Only a reply that passes strict validation becomes the
 * shared copy; a salvaged one serves this student alone.
 */
async function lessonContentFor(plan: CurriculumLesson, userId: string): Promise<LessonContent> {
  const { messages, cardTotal, listenTotal, quizTotal } = lessonGenerationRequest(plan);
  const promptHash = await hashAiRequest({ messages, jsonMode: true });
  const shared = await readLessonTemplate(plan, promptHash);
  if (shared) return shared;

  // Two writings at most: a strict-valid lesson about ANOTHER topic (owner
  // test, 2026-12-18: "Conditionals for Work Decisions" playing audio about
  // reading business documents) is written again, never saved or served.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let raw: string;
    try {
      raw = await callGateway(messages, true, {
        userId,
        operation: "lesson_generation",
        fast: true,
      });
    } catch (error) {
      // The background preparation of this very lesson may be running (one AI
      // call at a time per student): wait for its shared copy instead of failing.
      const code = (error as { code?: string } | null)?.code;
      if (code !== "concurrent_limit" && code !== "rate_limit") throw error;
      for (let waited = 0; waited < 60_000; waited += 3_000) {
        await new Promise((resolve) => setTimeout(resolve, 3_000));
        const ready = await readLessonTemplate(plan, promptHash);
        if (ready) return ready;
      }
      throw error;
    }
    const rawValue = jsonValue(raw);
    const parsedContent = generatedLessonSchema(cardTotal, listenTotal, quizTotal).safeParse(
      rawValue,
    );
    if (parsedContent.success) {
      if (!coherentForPlan(plan, parsedContent.data)) {
        console.error("Lesson content written about another topic", plan.key);
        continue;
      }
      await saveLessonTemplate(plan, promptHash, parsedContent.data);
      return parsedContent.data;
    }
    // One imperfect item (an extra field, a wrong count, an answer that does not
    // match its options) must not throw the whole lesson away: keep every item
    // that is valid on its own, and only fail when too few remain.
    console.error(
      "Lesson content failed strict validation",
      plan.key,
      parsedContent.error.issues.slice(0, 5),
    );
    const salvaged = salvageLessonContent(rawValue, cardTotal, quizTotal);
    const minimumQuiz = plan.isReviewTest
      ? quizTotal
      : Math.min(quizTotal, Math.max(5, Math.ceil(quizTotal * 0.7)));
    if (!salvaged || salvaged.quiz.length < minimumQuiz) {
      throw new Error("The AI could not write this lesson. Please try again.");
    }
    if (!coherentForPlan(plan, salvaged)) {
      console.error("Salvaged lesson content written about another topic", plan.key);
      continue;
    }
    return salvaged;
  }
  throw new Error("The AI could not write this lesson. Please try again.");
}

/**
 * Prepares a lesson's shared content in the background (the next lesson of
 * the path, while the student studies the current one), so opening it later
 * needs no AI wait. Never throws.
 */
export async function prepareLessonContent(plan: CurriculumLesson, userId: string) {
  try {
    await lessonContentFor(plan, userId);
  } catch (error) {
    console.warn("Preparing the next lesson failed", plan.key, error);
  }
}

export async function writeLesson(
  supabase: SupabaseClient<Database>,
  userId: string,
  plan: CurriculumLesson,
  /** Lesson saved earlier whose cards/quiz never arrived: only fill those in. */
  repairLessonId?: string,
): Promise<string> {
  const { listenTotal, quizTotal, questionCards } = lessonGenerationRequest(plan);
  const content = await lessonContentFor(plan, userId);

  if (!plan.isReviewTest) {
    const usable = (content.quiz ?? []).filter(
      (q) => q.question && Array.isArray(q.options) && q.options.length > 1 && q.correct_answer,
    );
    if (!usable.length) throw new Error("The AI could not write this lesson. Please try again.");
  }

  let lesson: { id: string } | null = repairLessonId ? { id: repairLessonId } : null;
  if (!lesson) {
    const video = await pickVideo(plan);
    const inserted = await (
      await contentWriter()
    )
      .from("lessons")
      .insert({
        title: plan.title,
        category: plan.category,
        level: plan.level,
        objective: plan.objective,
        summary: content.summary,
        transcript: content.transcript,
        transcript_pt: content.transcript_pt ?? "",
        video_url: video?.url ?? null,
        video_duration_seconds: video?.seconds ?? 0,
        sort_order: plan.index,
        curriculum_key: plan.key,
        unit_number: plan.unit,
        position_in_unit: plan.position,
        skill: plan.skill,
        created_by: userId,
        generated: true,
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) {
      throw new Error(inserted.error?.message ?? "Could not save this lesson.");
    }
    lesson = { id: inserted.data.id as string };
  } else {
    // Repairing a saved lesson also realigns its title, objective and text
    // with the plan: a row written about another topic (2026-12-18) keeps
    // playing the wrong audio until its transcript is replaced.
    await (
      await contentWriter()
    )
      .from("lessons")
      .update({
        title: plan.title,
        objective: plan.objective,
        summary: content.summary,
        transcript: content.transcript,
        transcript_pt: content.transcript_pt ?? "",
      })
      .eq("id", lesson.id);
  }

  const generatedCards = (content.flashcards ?? []).filter(
    (c) => c.word && (c.answer || c.definition || c.example) && flashcardCoherent(c),
  );
  const listenCards = generatedCards
    .filter((card) => card.card_type === "listen")
    .slice(0, listenTotal);
  const variedCards = generatedCards
    .filter((card) => card.card_type !== "listen")
    .slice(0, questionCards);
  const cards = [...listenCards, ...variedCards]
    .map((card) => ({ card, random: Math.random() }))
    .sort((a, b) => a.random - b.random)
    .map(({ card }) => card);
  // A repaired lesson keeps any flashcards that were already saved (no duplicates).
  const existingCards = repairLessonId
    ? ((
        await supabase
          .from("flashcards")
          .select("id", { count: "exact", head: true })
          .eq("lesson_id", repairLessonId)
      ).count ?? 0)
    : 0;
  if (cards.length && !existingCards) {
    await (await contentWriter()).from("flashcards").insert(
      cards.map((c, index) => ({
        lesson_id: lesson.id,
        word: String(c.word).slice(0, 120),
        translation: String(c.translation ?? "").slice(0, 200),
        definition: String(c.definition ?? c.example ?? "").slice(0, 300),
        pronunciation: String(c.pronunciation ?? "").slice(0, 120),
        example: String(c.example ?? "").slice(0, 400),
        prompt: String(c.prompt ?? c.word ?? "").slice(0, 240),
        answer: String(c.answer ?? c.definition ?? c.example ?? "").slice(0, 500),
        card_type: c.card_type === "listen" ? "listen" : "question",
        listen_text: String(
          c.card_type === "listen" ? c.listen_text || c.answer || c.example || c.word || "" : "",
        ).slice(0, 500),
        sort_order: index,
        difficulty: ["easy", "medium", "hard"].includes(String(c.difficulty))
          ? String(c.difficulty)
          : "medium",
        created_by: userId,
      })),
    );
  }

  const quiz = (content.quiz ?? [])
    .slice(0, quizTotal)
    .filter(
      (q) => q.question && Array.isArray(q.options) && q.options.length > 1 && q.correct_answer,
    );
  if (plan.isReviewTest && quiz.length !== quizTotal) {
    throw new Error(`The AI could not write all ${quizTotal} review questions. Please try again.`);
  }
  let existingQuizCount = 0;
  if (repairLessonId) {
    const { count } = await supabase
      .from("quizzes")
      .select("id", { count: "exact", head: true })
      .eq("lesson_id", repairLessonId);
    existingQuizCount = count ?? 0;
  }
  const missingQuiz = quiz.slice(existingQuizCount);
  if (missingQuiz.length) {
    // Non-review lesson quizzes are constrained by the prompt to the lesson's
    // grammar point, so grammar is a structural default rather than a guess.
    await insertQuizQuestions(
      supabase,
      userId,
      lesson.id as string,
      missingQuiz,
      plan.reviewUnits.length || plan.isReviewTest ? null : "grammar",
      existingQuizCount,
    );
  }

  return lesson.id as string;
}

/**
 * Opens one lesson of the fixed curriculum. The lesson only unlocks when the
 * previous one of the same level is finished; the content is written by the AI
 * the first time the student opens it and reused afterwards.
 */
