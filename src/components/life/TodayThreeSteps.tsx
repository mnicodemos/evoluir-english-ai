import { BookOpen, HeartHandshake, Target } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useLifeT } from "@/components/life/LifeNav";

/**
 * Today in 3 steps (2026-12-16 remodel): the top of Life+ answers "what do
 * I do now?" with one English step, one wellbeing step and one life/goal
 * step, each jumping to its section below. Stacked on phones, three columns
 * from sm up; text wraps, nothing is truncated or overlapped.
 */
export function TodayThreeSteps() {
  const { t } = useLifeT();
  const steps: {
    icon: LucideIcon;
    title: string;
    text: string;
    href: string;
    tone: string;
  }[] = [
    {
      icon: BookOpen,
      title: t("1 · English"),
      text: t("Do the practice EVO recommended for today."),
      href: "#today-plan",
      tone: "bg-brand-green/15 text-brand-green",
    },
    {
      icon: HeartHandshake,
      title: t("2 · Wellbeing"),
      text: t("Breathe, meditate in English or read your level's PDF."),
      href: "#bem-estar",
      tone: "bg-rose-400/15 text-rose-300",
    },
    {
      icon: Target,
      title: t("3 · Life and goals"),
      text: t("Take one small step on a goal, task or habit."),
      href: "#today-plan",
      tone: "bg-sky-400/15 text-sky-300",
    },
  ];
  return (
    <section aria-labelledby="today-three-steps-title" className="min-w-0">
      <h2
        id="today-three-steps-title"
        className="font-display text-base font-semibold leading-tight"
      >
        {t("Today in 3 steps")}
      </h2>
      <ul className="mt-2 grid min-w-0 gap-2 sm:grid-cols-3">
        {steps.map((step) => (
          <li key={step.title} className="min-w-0">
            <a
              href={step.href}
              className="flex h-full min-w-0 items-start gap-2.5 rounded-xl bg-secondary/50 p-3 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60"
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-lg ${step.tone}`}
              >
                <step.icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold leading-snug">
                  {step.title}
                </span>
                <span className="mt-0.5 block break-words text-xs leading-snug text-muted-foreground">
                  {step.text}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
