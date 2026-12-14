import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { missionPrimaryStep, type MissionStep } from "@/lib/todayMission";
import { cn } from "@/lib/utils";

/**
 * Today's mission: 3 numbered step tiles, exactly one filled CTA (the first
 * open step). Labels and details wrap inside their tile — never truncated —
 * so the whole path stays readable on a 360 px phone (owner report,
 * 2026-12-14: the one-line strip cut every label with an ellipsis).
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
      className="card-soft order-1 flex min-w-0 items-stretch gap-3 px-3 py-2.5 lg:order-none"
    >
      <div className="hidden shrink-0 flex-col justify-center sm:flex">
        <h2 className="font-display text-sm font-semibold leading-tight">
          {translate("Today's mission")}
        </h2>
        {primary ? (
          <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
            {steps.reduce((total, step) => total + step.minutes, 0)} min
          </p>
        ) : (
          <p className="mt-0.5 text-[11px] font-semibold leading-tight text-brand-green">
            {translate("Mission done")}
          </p>
        )}
      </div>
      <ol className="grid min-w-0 flex-1 grid-cols-3 gap-1.5 sm:gap-2">
        {steps.map((step, index) => {
          const isPrimary = primary?.key === step.key;
          return (
            <li key={step.key} className="min-w-0">
              <Link
                to={step.to}
                aria-current={isPrimary ? "step" : undefined}
                aria-label={`${translate(step.label)} · ${step.minutes} min`}
                className={cn(
                  "flex h-full min-h-[4.25rem] flex-col justify-between gap-1.5 rounded-xl px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60 sm:min-h-[3.75rem]",
                  isPrimary
                    ? "bg-brand-green text-black hover:bg-brand-green/90"
                    : "bg-white/[0.04] text-foreground ring-1 ring-inset ring-white/10 hover:bg-white/[0.08]",
                  step.done && "opacity-75",
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border text-[11px] font-bold",
                      step.done
                        ? "border-brand-green bg-brand-green/15 text-brand-green"
                        : isPrimary
                          ? "border-black/40"
                          : "border-border text-muted-foreground",
                    )}
                    aria-hidden="true"
                  >
                    {step.done ? <Check className="size-3" strokeWidth={3} /> : index + 1}
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-semibold leading-none",
                      isPrimary ? "text-black/70" : "text-muted-foreground",
                    )}
                  >
                    {step.minutes} min
                  </span>
                  {isPrimary ? (
                    <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden="true" />
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className="block break-words text-[13px] font-semibold leading-tight">
                    {translate(step.label)}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 block break-words text-[10px] leading-tight",
                      isPrimary ? "text-black/70" : "text-muted-foreground",
                    )}
                  >
                    {step.detailCount ? `${step.detailCount} · ` : null}
                    {translate(step.detail)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
