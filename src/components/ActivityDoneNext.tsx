import { Link } from "@tanstack/react-router";
import { ArrowRight, CircleCheck } from "lucide-react";

/**
 * Standard activity closing: done seal + the single next step, so finishing
 * anything always answers "what now?" without going back to decide on Home.
 */
export function ActivityDoneNext({
  doneLabel,
  nextLabel,
  nextTo = "/dashboard",
  translate,
}: {
  doneLabel: string;
  nextLabel?: string;
  nextTo?: string;
  translate: (label: string) => string;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-brand-green/10 px-3 py-2">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-green">
        <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
        {translate(doneLabel)}
      </span>
      <Link
        to={nextTo}
        className="ml-auto inline-flex items-center gap-1 rounded-md bg-brand-green px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-brand-green/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60"
      >
        {translate(nextLabel ?? "Next step: today's mission")}
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
