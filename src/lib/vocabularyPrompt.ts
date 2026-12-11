export function vocabularySourcePrompt(count: number, hasLessons: boolean): string {
  return hasLessons
    ? `Pick exactly ${count} useful English words or short expressions that come from the lessons listed by the user. `
    : `Pick exactly ${count} useful English words or short expressions for everyday communication at the student's CEFR level. No opened lessons are required. Set lesson_title to an empty string. `;
}