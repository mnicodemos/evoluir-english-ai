import { useEffect } from "react";

import { LoadingNotice } from "@/components/LoadingNotice";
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
        Evoluir<span className="text-brand-green">+</span> English AI
      </span>
      {/* A moving bar, so the first load never looks frozen. */}
      <div className="h-1 w-32 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <div className="loading-notice-bar h-full w-1/3 rounded-full bg-brand-green" />
      </div>
    </div>
  );
}

/** A thin loader inside the page area: menus and bars stay where they are. */
export function InlinePageLoader() {
  return (
    <div className="dashboard-shell dark flex min-h-[40vh] flex-1 items-center justify-center bg-background text-foreground">
      <LoadingNotice className="w-full max-w-xs" />
    </div>
  );
}
