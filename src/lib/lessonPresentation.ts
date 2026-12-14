/** A unit category describes its theme, not the skill of each individual lesson. */
export function lessonSkillLabel(skill: string | null | undefined, category: string): string {
  const value = skill || category;
  return value === "talking" ? "Speaking" : value.charAt(0).toUpperCase() + value.slice(1);
}

export function finalTestDescription(level: string): string {
  return level.toLowerCase() === "c2"
    ? "30 questions. Score 70% or more to complete C2, the highest CEFR level."
    : "30 questions. Score 70% or more to move up to the next level.";
}
