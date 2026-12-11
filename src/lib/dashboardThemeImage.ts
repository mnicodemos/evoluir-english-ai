import type { AppTheme } from "@/lib/appTheme";

const ORIGINAL_DASHBOARD_EVO_FILENAME = "1793497446584.webp";

/**
 * The owner's current Dashboard portrait has a matched blue-light edition for
 * Soft. Other Admin images stay untouched until they have their own edition.
 * Both phone and desktop windows call this same selector.
 */
export function dashboardEvoImageForTheme(
  originalImage: string | null | undefined,
  theme: AppTheme,
  softImage: string,
): string | null | undefined {
  if (
    theme === "google-dark" &&
    originalImage?.endsWith(`/desktop/${ORIGINAL_DASHBOARD_EVO_FILENAME}`)
  ) {
    return softImage;
  }
  return originalImage;
}
