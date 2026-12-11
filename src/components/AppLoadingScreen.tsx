import { useEffect } from "react";

import symbolDark from "@/assets/evoluir-symbol-dark.webp";
import symbolLight from "@/assets/evoluir-symbol-light.webp";
import { useAppTheme } from "@/lib/appTheme";

// Once the first app load has completed, route changes use an inline loader.
let appBooted = false;

export function isAppBooted() {
  return appBooted;
}

/** Theme-aware splash for the first load of signed-in pages. */
export function AppLoadingScreen() {
  const { theme } = useAppTheme();
  const isGoogleDark = theme === "google-dark";
  const booted = appBooted;

  useEffect(() => {
    return () => {
      appBooted = true;
    };
  }, []);

  if (booted) return <InlinePageLoader />;

  return (
    <div
      className={
        isGoogleDark
          ? "dashboard-shell dark fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background text-foreground"
          : "dashboard-shell fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#f7f5ff] text-[#191a2c]"
      }
      role="status"
      aria-busy="true"
      aria-label="Loading"
    >
      <img
        src={isGoogleDark ? symbolLight : symbolDark}
        alt="Evoluir+ English AI"
        width={255}
        height={512}
        fetchPriority="high"
        className="h-24 w-auto animate-pulse"
      />
      <span className="font-display text-base font-semibold" translate="no">
        Evoluir<span className={isGoogleDark ? "text-brand-green" : "text-[#6750a4]"}>+</span>{" "}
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
