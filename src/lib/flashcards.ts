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

const IRREGULAR_FORMS: Record<string, string[]> = {
  wake: ["woke", "woken"],
  take: ["took", "taken"],
  find: ["found"],
  run: ["ran"],
  go: ["went", "gone"],
  get: ["got", "gotten"],
  make: ["made"],
  come: ["came"],
  give: ["gave", "given"],
  see: ["saw", "seen"],
  bring: ["brought"],
  think: ["thought"],
  buy: ["bought"],
  teach: ["taught"],
  catch: ["caught"],
  leave: ["left"],
  feel: ["felt"],
  keep: ["kept"],
  sleep: ["slept"],
  speak: ["spoke", "spoken"],
  write: ["wrote", "written"],
  read: ["read"],
  begin: ["began", "begun"],
  choose: ["chose", "chosen"],
  drive: ["drove", "driven"],
  eat: ["ate", "eaten"],
  forget: ["forgot", "forgotten"],
  grow: ["grew", "grown"],
  know: ["knew", "known"],
  sing: ["sang", "sung"],
  sit: ["sat"],
  stand: ["stood"],
  tell: ["told"],
  understand: ["understood"],
  wear: ["wore", "worn"],
  win: ["won"],
  lose: ["lost"],
  meet: ["met"],
  pay: ["paid"],
  say: ["said"],
  sell: ["sold"],
  send: ["sent"],
  spend: ["spent"],
  build: ["built"],
  draw: ["drew", "drawn"],
  fall: ["fell", "fallen"],
  fly: ["flew", "flown"],
  hear: ["heard"],
  hold: ["held"],
  lead: ["led"],
  put: ["put"],
  set: ["set"],
  cut: ["cut"],
  hit: ["hit"],
  let: ["let"],
  shut: ["shut"],
  break: ["broke", "broken"],
  do: ["did", "done", "does"],
  have: ["had", "has"],
  be: ["am", "is", "are", "was", "were", "been"],
  is: ["isn't", "was", "were"],
  are: ["aren't", "was", "were"],
  am: ["is", "are"],
};

/** The forms one word can take in a sentence: itself, its endings, its irregular past. */
function wordForms(word: string): Set<string> {
  const forms = new Set<string>([word, ...(IRREGULAR_FORMS[word] ?? [])]);
  forms.add(`${word}s`);
  forms.add(`${word}es`);
  forms.add(`${word}ed`);
  forms.add(`${word}ing`);
  if (word.endsWith("e")) {
    forms.add(`${word.slice(0, -1)}ing`);
    forms.add(`${word}d`);
  }
  if (/[^aeiou]y$/.test(word)) {
    forms.add(`${word.slice(0, -1)}ies`);
    forms.add(`${word.slice(0, -1)}ied`);
  }
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(word)) {
    const doubled = word + word.at(-1);
    forms.add(`${doubled}ed`);
    forms.add(`${doubled}ing`);
  }
  return forms;
}

function textTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[“”"()[\]]/g, " ")
    .split(/\s+/)
    .map((token) => token.replace(/^[.,!?;:]+|[.,!?;:]+$/g, ""))
    .filter(Boolean);
}

/**
 * Whether a sentence really uses the card's word (owner tests, 2026-12-16:
 * "wake up" with the example "I get up at 7…", "take up" explained only by
 * "start", "then" with "after that"). The main word must appear in one of
 * its forms, and a phrasal verb's particle with it; a synonym in its place
 * is a different item, however close the meaning.
 */
const GRAMMAR_LABEL_WORDS = new Set([
  "past",
  "present",
  "future",
  "tense",
  "grammar",
  "verb",
  "noun",
  "adjective",
  "adverb",
  "pronoun",
  "question",
  "negative",
  "affirmative",
  "plural",
  "singular",
  "comparative",
  "superlative",
  "conditional",
  "passive",
  "active",
  "reported",
  "article",
  "preposition",
  "conjunction",
  "modal",
  "auxiliary",
  "perfect",
  "continuous",
  "simple",
  "form",
  "forms",
  "structure",
  "usage",
  "difference",
]);

/**
 * A vocabulary item ("wake up", "then") as opposed to a grammar label
 * ("Past simple -ed"), whose example legitimately never spells the label.
 * Only vocabulary items are held to using their own word in every sentence.
 */
export function isVocabularyWord(word: string | null | undefined): boolean {
  const value = (word ?? "")
    .trim()
    .toLowerCase()
    .replace(/^to\s+/, "");
  if (!value || value.length > 30 || !/^[a-zà-ÿ']+(?: [a-zà-ÿ']+)*$/.test(value)) return false;
  const parts = value.split(/\s+/);
  return parts.length <= 3 && !parts.some((part) => GRAMMAR_LABEL_WORDS.has(part));
}

export function textUsesWord(text: string | null | undefined, word: string | null | undefined) {
  const phrase = (word ?? "")
    .trim()
    .toLowerCase()
    .replace(/^to\s+/, "");
  if (!phrase || !text?.trim()) return false;
  const parts = phrase.split(/\s+/).filter(Boolean);
  const tokens = textTokens(text);
  const mainForms = wordForms(parts[0]!);
  if (!tokens.some((token) => mainForms.has(token))) return false;
  return parts.slice(1).every((particle) => tokens.includes(particle));
}

/** A stored text cut off with an ellipsis is never shown as a finished line. */
export function isTruncatedText(text: string | null | undefined): boolean {
  return /(?:…|\.\.\.)["')\]]?\s*$/.test((text ?? "").trim());
}

/**
 * The example worth showing on a card: complete, and using the card's own
 * word. An incoherent or cut-off example is hidden instead of teaching the
 * neighbouring item (the stored cards from before the generation check).
 */
export function coherentExample(card: { word?: string | null; example?: string | null }): string {
  const example = card.example?.trim() ?? "";
  if (!example || isTruncatedText(example)) return "";
  if (!isVocabularyWord(card.word)) return example;
  return textUsesWord(example, card.word) ? example : "";
}

/**
 * The sentence a listen card plays: the card's own answer sentence only.
 * Generated listen_text sometimes carried the neighbouring dialogue lines
 * with it, so the audio read the question before the answer (test report,
 * 2026-12-14, seen at every level). When the answer sentence is inside the
 * stored text, that sentence alone is played; a stored text that never uses
 * the card's word is not played at all — the answer itself is.
 */
export function listenAudioText(card: {
  card_type?: string | null;
  listen_text?: string | null;
  answer?: string | null;
  example?: string | null;
  word?: string | null;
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
  if (sentences.length <= 1) {
    // One stored sentence that is not about this card plays the answer instead.
    if (
      isVocabularyWord(card.word) &&
      answer &&
      !textUsesWord(stored, card.word) &&
      !sameText(stored, answer)
    )
      return answer;
    return stored;
  }
  const own = answer
    ? sentences.find((sentence) => sameText(sentence, answer) || sentence.includes(answer))
    : undefined;
  if (own) {
    // A sentence carrying the answer plus a neighbouring clause plays the
    // answer alone, never the neighbour with it.
    const extraWords = own.split(/\s+/).length - answer.split(/\s+/).length;
    return extraWords > 6 ? answer : own;
  }
  const last = sentences[sentences.length - 1]!;
  if (isVocabularyWord(card.word) && answer && !textUsesWord(last, card.word)) return answer;
  return last;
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

/**
 * Generated fields must belong to the same item (owner tests, 2026-12-16:
 * "then" with "after that", "wake up" with "I get up at 7…", "find" answered
 * by "find out"). Every sentence field present must use the card's own word;
 * the answer may be a synonym definition ("take up" = "start"), so it is
 * only checked when it is a sentence, and a card with no sentence field at
 * all still needs an answer.
 */
export function flashcardCoherent(card: {
  word?: string | null;
  example?: string | null;
  answer?: string | null;
  listen_text?: string | null;
}): boolean {
  const word = (card.word ?? "").trim();
  if (!word) return false;
  const example = card.example?.trim() ?? "";
  const listen = card.listen_text?.trim() ?? "";
  const answer = card.answer?.trim() ?? "";
  if (example && isTruncatedText(example)) return false;
  if (isVocabularyWord(word)) {
    if (example && !textUsesWord(example, word)) return false;
    if (listen && !textUsesWord(listen, word)) return false;
  }
  if (!example && !listen) return answer.length > 0;
  return true;
}
