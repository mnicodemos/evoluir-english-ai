import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** After this long the notice says the wait is unusual and offers a reload. */
export const LOADING_SLOW_AFTER_MS = 10_000;

/**
 * A clear "this is loading" line for waits a skeleton alone does not explain
 * (owner report, 2026-12-11: screens stayed empty or on grey boxes for
 * seconds with no sign of progress): a spinner, what is loading and a moving
 * bar; after ten seconds it says the wait is longer than usual and offers a
 * reload, so the student is never left guessing.
 */
export function LoadingNotice({
  label = "Loading…",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), LOADING_SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn("space-y-2", className)}>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <span
          className="size-4 shrink-0 animate-spin rounded-full border-2 border-white/15 border-t-brand-green"
          aria-hidden="true"
        />
        <span>{label}</span>
      </p>
      <div
        className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-white/10"
        aria-hidden="true"
      >
        <div className="loading-notice-bar h-full w-1/3 rounded-full bg-brand-green" />
      </div>
      {slow ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>This is taking longer than usual. Your connection may be slow.</span>
          <button
            type="button"
            className="font-medium text-brand-green underline-offset-2 hover:underline"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </p>
      ) : null}
    </div>
  );
}
