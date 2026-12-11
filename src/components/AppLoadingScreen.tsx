import { useEffect } from "react";

import symbolLight from "@/assets/evoluir-symbol-light.webp";

// Once the first app load has completed, route changes use an inline loader.
let appBooted = false;

export function isAppBooted() {
  return appBooted;
}

/** Theme-aware splash for the first load of signed-in pages. */
export function AppLoadingScreen() {
  const booted = appBooted;

  useEffect(() => {
    return () => {
      appBooted = true;
    };
  }, []);

  if (booted) return <InlinePageLoader />;

  return (
    <div
      className="dashboard-shell dark fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background text-foreground"
      role="status"
      aria-busy="true"
      aria-label="Loading"
    >
      <img
        src={symbolLight}
        alt="Evoluir+ English AI"
        width={255}
        height={512}
        fetchPriority="high"
        className="h-24 w-auto animate-pulse"
      />
      <span className="font-display text-base font-semibold" translate="no">
        Evoluir<span className="text-brand-green">+</span>{" "}
        English AI
      </span>
    </div>
  );
}

/** A thin loader inside the page area: menus and bars stay where they are. */
export function InlinePageLoader() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading"
      className="flex min-h-[40vh] flex-1 items-center justify-center"
    >
      <span className="size-6 animate-spin rounded-full border-2 border-white/10 border-t-brand-green" />
    </div>
  );
}
