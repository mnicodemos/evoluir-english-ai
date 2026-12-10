import { DAILY_REVIEW_LIMIT, isDue, type ReviewState } from "@/lib/vocabularyReview";

/**
 * Due vocabulary reviews, capped at what the Vocabulary page brings back in a
 * day (DAILY_REVIEW_LIMIT), so a reminder never promises more than it shows.
 */
export function shownReviewCount(due: number): number {
  return Math.max(0, Math.min(due, DAILY_REVIEW_LIMIT));
}

export function countDueReviews(states: ReviewState[], now = new Date()): number {
  return shownReviewCount(states.filter((state) => isDue(state, now)).length);
}

/** "1 palavra para revisar" / "3 palavras para revisar" (push copy is Portuguese). */
export function reviewWordsPt(count: number): string {
  return count === 1 ? "1 palavra para revisar" : `${count} palavras para revisar`;
}

/** The study plan's day to do now, as the pushes mention it. */
export type PlanTaskForPush = { title: string; status: "today" | "missed" } | null;

function planLinePt(task: PlanTaskForPush): string {
  if (!task) return "";
  return task.status === "missed"
    ? `Etapa pendente do plano: ${task.title}`
    : `Etapa de hoje: ${task.title}`;
}

/** Morning word-of-the-day body, with the plan's day and due reviews when there are any. */
export function wordOfDayBody(
  base: string,
  due: number,
  extra = "",
  planTask: PlanTaskForPush = null,
): string {
  const shown = shownReviewCount(due);
  const plan = planTask ? ` · ${planLinePt(planTask)}` : "";
  const reviews = shown ? ` · ${reviewWordsPt(shown)} pendentes` : "";
  return `${base}${plan}${reviews}${extra}`.slice(0, 280);
}

/** Evening reminder for a student who has not met today's goal yet. */
export function studyReminder(
  due: number,
  planTask: PlanTaskForPush = null,
): { title: string; body: string; path: string } {
  const shown = shownReviewCount(due);
  if (planTask) {
    const reviews = shown ? ` Depois, ${reviewWordsPt(shown)}.` : "";
    return {
      title: "Seu momento de inglês",
      body: `${planLinePt(planTask)}. Conclua esta etapa para avançar no plano.${reviews}`.slice(0, 280),
      path: "/study-plan",
    };
  }
  if (!shown) {
    return {
      title: "Hora de estudar inglês 📚",
      body: "Sua meta de hoje ainda está aberta. Faça uma atividade rápida para manter sua sequência.",
      path: "/dashboard",
    };
  }
  return {
    title: "Hora de estudar inglês 📚",
    body: `Você tem ${reviewWordsPt(shown)} pendentes. Revise agora para avançar no vocabulário.`,
    path: "/vocabulary",
  };
}

/** Evening reminder line for today's goal steps still open; they also close the study day. */
export function goalStepsLinePt(open: number): string {
  if (open <= 0) return "";
  return open === 1
    ? "1 passo das suas metas ainda está pendente."
    : `${open} passos das suas metas ainda estão pendentes.`;
}

/**
 * When the Final Test opened: the completion time of the lesson that reached
 * the required count (completions in any order); null when not reached.
 */
export function finalTestUnlockedAt(completedAt: readonly string[], required: number) {
  const times = completedAt
    .map((iso) => Date.parse(iso))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  return required > 0 && times.length >= required ? times[required - 1]! : null;
}

/** The one push the morning after the Final Test opens (user request, 2026-10-23). */
export function finalTestUnlockedPush(
  level: string,
  required: number,
): { title: string; body: string; path: string } {
  const current = level.toUpperCase();
  const order = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const next = order[order.indexOf(current) + 1];
  return {
    title: "Prova Final liberada",
    body: next
      ? `Você concluiu ${required} lições do ${current}. Faça a Prova Final e suba para o ${next}!`
      : `Você concluiu ${required} lições do ${current}. Faça a Prova Final e conclua o nível!`,
    path: "/learning",
  };
}

/** Evening reminder line while today's daily reading is still open (user request). */
export const READING_REMINDER_LINE_PT = "Leitura do dia pendente.";

/**
 * Life+ AI's open tasks of the day (user request: notify them), as a line of
 * the morning push and the evening reminder.
 */
export function lifeTasksLinePt(open: number): string {
  if (open <= 0) return "";
  return open === 1
    ? "1 tarefa do Life+ AI pendente"
    : `${open} tarefas do Life+ AI pendentes`;
}

/** Evening push for a student whose study day is done but whose Life+ AI tasks are still open. */
export function lifeTasksReminder(open: number): { title: string; body: string; path: string } {
  return {
    title: "Tarefas do dia",
    body:
      open === 1
        ? "Você tem 1 tarefa do Life+ AI pendente. Acesse para concluir."
        : `Você tem ${open} tarefas do Life+ AI pendentes. Acesse para concluir!`,
    path: "/life",
  };
}
