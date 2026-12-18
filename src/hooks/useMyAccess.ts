import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyAccess } from "@/lib/billing/entitlements.functions";
export { resolveIsPremium } from "@/lib/billing/subscriptionView";

/**
 * One plan authority everywhere (owner test 2026-12-18: Premium on one
 * screen, Free in the dashboard menu): entitlements decide, the profile
 * row is only the placeholder while access loads.
 */
export function useMyAccess() {
  const fetchAccess = useServerFn(getMyAccess);
  return useQuery({ queryKey: ["my-access"], queryFn: () => fetchAccess(), staleTime: 60_000 });
}

