import { ArrowRight, Check } from "lucide-react";
import { missionPrimaryStep, type MissionStep } from "@/lib/todayMission";
import { cn } from "@/lib/utils";

/**
 * Today's mission, rethought after the tile block overlapped the blocks
 * below it on phones (owner report, 2026-12-14): it is NOT a block of its
 * own and it moves nothing. It lives in the header subtitle's own line —
 * space the Home already had — as three numbered step links, with exactly
 * one primary step (the first still open) filled and named. On phones only
 * the primary step's one-word label shows beside the numbers, so no label
 * is ever truncated; from sm up every step is named with its minutes.
 * The blocks below keep their original heights and positions.
 *
 * Desktop fix (owner report, 2026-12-14): the steps opened on phones but
 * not on desktop. The desktop header row has a fixed height and the
 * mission line sits at its lower edge, where the following card row could
 * intercept the clicks. The nav therefore carries its own stacking layer
 * (relative + z-50 + pointer-events-auto) and each step is a plain anchor
 * to the same destination the phone tap opens, so a desktop click always
 * navigates exactly like the mobile one.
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
    <nav
      aria-label={translate("Today's mission")}
      className="pointer-events-auto relative z-50 mt-0.5 flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[11px] leading-tight text-muted-foreground sm:mt-1 sm:gap-2 sm:text-sm"
    >
      <span className="font-semibold text-foreground/85">
        {/* Phones keep it to one word so the line fits beside the header
            icons without pushing or cutting anything. */}
        <span className="sm:hidden">{translate("Mission")}</span>
        <span className="hidden sm:inline">
          {primary ? translate("Today's mission") : translate("Mission done")}
        </span>
      </span>
      <ol className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        {steps.map((step, index) => {
          const isPrimary = primary?.key === step.key;
          return (
            <li key={step.key} className="min-w-0">
              <a
                href={step.to}
                aria-current={isPrimary ? "step" : undefined}
                aria-label={`${translate(step.label)} · ${step.minutes} min`}
                title={`${translate(step.label)} · ${step.minutes} min`}
                className={cn(
                  "pointer-events-auto relative z-50 flex cursor-pointer items-center gap-1 rounded-full py-0.5 pl-0.5 pr-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60",
                  isPrimary
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                  step.done && "opacity-70",
                )}
              >
                <span
                  className={cn(
                    "grid size-[18px] shrink-0 place-items-center rounded-full border text-[10px] font-bold leading-none sm:size-5 sm:text-[11px]",
                    step.done
                      ? "border-brand-green bg-brand-green/15 text-brand-green"
                      : isPrimary
                        ? "border-brand-green bg-brand-green text-black"
                        : "border-border text-muted-foreground",
                  )}
                  aria-hidden="true"
                >
                  {step.done ? <Check className="size-3" strokeWidth={3} /> : index + 1}
                </span>
                {/* Phones name only the primary step (one word, never cut);
                    wider screens name every step with its minutes. */}
                <span className={cn("min-w-0", !isPrimary && "max-sm:hidden")}>
                  <span className="sm:hidden">{translate(step.shortLabel)}</span>
                  <span className="hidden sm:inline">
                    {translate(step.label)}
                    <span className="text-muted-foreground"> · {step.minutes} min</span>
                  </span>
                </span>
                {isPrimary ? (
                  <ArrowRight
                    className="size-3.5 shrink-0 text-brand-green max-sm:hidden"
                    aria-hidden="true"
                  />
                ) : null}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
