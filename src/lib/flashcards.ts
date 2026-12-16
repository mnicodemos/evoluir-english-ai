import type { Flashcard } from "@/hooks/useLearning";

/**
 * Whether a card asks from Portuguese to English: at A1-A2, every other card
 * with a translation (owner request, 2026-10-30: recalling an English
 * definition stalls beginners, and producing the word trains speaking).
 */
export function reversedCard(
  card: Pick<Flashcard, "card_type" | "translation">,
  position: number,
  level?: string | null,
) {
  const beginner = ["a1", "a2"].includes(String(level ?? "").toLowerCase());
  return (
    beginner && card.card_type !== "listen" && !!card.translation?.trim() && position % 2 === 1
  );
}

/**
 * The lesson cards of today's review, one rule for the count and the deck
 * (owner report, 2026-10-31: the Dashboard said 80 to review and the deck held
 * 114, since the count left out cards never rated): a card of a lesson the
 * student opened (or one already rated) that was never rated, or whose review
 * date has arrived.
 */
export function isFlashcardDue(
  card: { id: string; lesson_id: string | null },
  state: { next_review_date: string } | undefined,
  startedLessonIds: ReadonlySet<string>,
  today: string,
): boolean {
  const unlocked = !card.lesson_id || startedLessonIds.has(card.lesson_id) || Boolean(state);
  if (!unlocked) return false;
  return !state || state.next_review_date <= today;
}

/**
 * Which card the deck shows, one rule for the card, the counter and the
 * finished state (owner report: at 10/10 the last card stayed on screen,
 * since the selection looked only at the Again queue, not at `done`): a
 * finished session shows the next Again card while the queue has one, and no
 * card at all once the queue is empty.
 */
export function sessionCardState<T extends { id: string }>(
  cards: ReadonlyArray<T>,
  saved: { index: number; done: boolean },
  again: readonly string[],
) {
  const index = Math.min(saved.index, Math.max(0, cards.length - 1));
  const inMainDeck = !saved.done && index < cards.length;
  const relearning = !inMainDeck && again.length > 0;
  const card = relearning
    ? cards.find((item) => item.id === again[0])
    : inMainDeck
      ? cards[index]
      : undefined;
  const position = relearning ? cards.length + 1 : index;
  return { index, inMainDeck, relearning, card, position };
}

/**
 * The sentence a listen card plays: the card's own answer sentence only.
 * Generated listen_text sometimes carried the neighbouring dialogue lines
 * with it, so the audio read the question before the answer (test report,
 * 2026-12-14, seen at every level). When the answer sentence is inside the
 * stored text, that sentence alone is played; a multi-sentence text that
 * does not contain the answer keeps its last sentence, the reply itself.
 */
export function listenAudioText(card: {
  card_type?: string | null;
  listen_text?: string | null;
  answer?: string | null;
  example?: string | null;
}): string {
  const stored =
    card.listen_text?.trim() || (card.card_type === "listen" ? (card.example?.trim() ?? "") : "");
  if (!stored) return "";
  const answer = card.answer?.trim() ?? "";
  const sentences = stored
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return stored;
  const own = answer
    ? sentences.find((sentence) => sameText(sentence, answer) || sentence.includes(answer))
    : undefined;
  return own ?? sentences[sentences.length - 1]!;
}

/** A lesson the student opened or answered, whose cards join the review. */
export function lessonStarted(lesson: {
  video_progress: number | null;
  progress: number | null;
  completed_at: string | null;
}): boolean {
  return (lesson.video_progress ?? 0) > 0 || (lesson.progress ?? 0) > 0 || !!lesson.completed_at;
}

/** True only after the student has actually rated a flashcard at least once. */
export function isFlashcardReviewed(
  state: { times_reviewed?: number | null } | undefined,
): boolean {
  return (state?.times_reviewed ?? 0) > 0;
}

function sameText(a: string, b: string) {
  const fold = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/[.!?…]+$/u, "");
  return fold(a) === fold(b);
}

/**
 * The Portuguese line on a card's back. The stored translation is of the
 * card's word; when the back shows a whole sentence instead (a listen card:
 * "Good morning. My name is Ana."), a bare "Bom dia" under it read as an
 * incomplete translation of the sentence (owner report, 2026-12-11), so the
 * line names the word it translates.
 */
export function cardTranslationLine(
  card: Pick<Flashcard, "word" | "translation">,
  answerText: string,
): string {
  const translation = card.translation?.trim() ?? "";
  if (!translation) return "";
  const word = card.word?.trim() ?? "";
  return word && !sameText(word, answerText) ? `${word} = ${translation}` : translation;
}

/**
 * What a card means, for the lesson guide: its definition, never its own word
 * repeated (owner report, 2026-12-11: a C1 card read "proxy: Proxy", since a
 * question card's answer is the word itself).
 */
export function cardMeaning(card: {
  word: string;
  definition?: string | null | undefined;
  answer?: string | null | undefined;
}): string {
  const candidates = [card.answer, card.definition].map((value) => String(value ?? "").trim());
  return candidates.find((value) => value && !sameText(value, card.word)) ?? "";
}

/** Generated fields must belong to same item (2026-12-16: "then" with "after that"). */
export function flashcardCoherent(card: {
  word?: string | null;
  example?: string | null;
  answer?: string | null;
  listen_text?: string | null;
}): boolean {
  const word = (card.word ?? "")
    .trim()
    .toLowerCase()
    .replace(/^to\s+/, "");
  if (!word) return false;
  const core =
    word
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .at(-1) ?? word;
  return [card.example, card.answer, card.listen_text].some((v) => {
    const f = (v ?? "").toLowerCase();
    return f.includes(word) || f.includes(core);
  });
}
