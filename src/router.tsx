import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { InlinePageLoader } from "./components/AppLoadingScreen";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Short window so navigating back to a screen reuses what was just
        // loaded instead of refetching the same rows. Invalidation after an
        // activity still refreshes immediately.
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // The page's code starts loading when a link is touched or hovered, so
    // the page is ready by the time the tap lands.
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    // A page that is not ready within a moment shows a loading line in its own
    // place (owner report, 2026-12-11: the previous screen stayed up as if it
    // were the new one). Kept on screen long enough not to flicker.
    defaultPendingComponent: InlinePageLoader,
    defaultPendingMs: 200,
    defaultPendingMinMs: 300,
  });

  return router;
};
