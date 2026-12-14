import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { missionPrimaryStep, type MissionStep } from "@/lib/todayMission";
import { cn } from "@/lib/utils";

/**
 * Today's mission strip: 3 numbered steps, exactly one filled CTA (the first
 * open step); the others are plain text links, so the student never has to
 * choose between competing buttons on the Home.
 */
export function TodayMission({
  steps,
  translate,
}: {
  steps: MissionStep[];
  translate: (label: string) => string;
}) {
  const primary = missionPrimaryStep(steps);
  return (
    <section
      aria-label={translate("Today's mission")}
      className="card-soft order-1 flex min-w-0 items-center gap-2 px-3 py-2 lg:order-none"
    >
      <h2 className="hidden shrink-0 font-display text-sm font-semibold sm:block">
        {translate("Today's mission")}
      </h2>
      <ol className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
        {steps.map((step, index) => {
          const isPrimary = primary?.key === step.key;
          return (
            <li key={step.key} className="min-w-0">
              <Link
                to={step.to}
                aria-current={isPrimary ? "step" : undefined}
                className={cn(
                  "flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60",
                  isPrimary
                    ? "bg-brand-green font-semibold text-black hover:bg-brand-green/90"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  step.done && "opacity-70",
                )}
              >
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-full border text-[11px] font-bold",
                    step.done
                      ? "border-brand-green bg-brand-green/15 text-brand-green"
                      : isPrimary
                        ? "border-black/40"
                        : "border-border",
                  )}
                  aria-hidden="true"
                >
                  {step.done ? <Check className="size-3" strokeWidth={3} /> : index + 1}
                </span>
                <span className="min-w-0 truncate">
                  {translate(step.label)}
                  <span className="hidden xl:inline"> · {step.minutes} min</span>
                </span>
                {isPrimary ? (
                  <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden="true" />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ol>
      {!primary ? (
        <span className="shrink-0 text-xs font-semibold text-brand-green">
          {translate("Mission done")}
        </span>
      ) : null}
    </section>
  );
}
