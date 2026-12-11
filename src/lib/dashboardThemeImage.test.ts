import { describe, expect, it } from "vitest";

import { dashboardEvoImageForTheme } from "./dashboardThemeImage";

const original = "https://cdn.example/dashboard-home-images/desktop/1793497446584.webp";
const soft = "/__l5e/assets-v1/asset-id/evo-dashboard-soft-blue.webp";

describe("Dashboard EVO theme portrait", () => {
  it("keeps the owner's aqua portrait in the original Dark theme", () => {
    expect(dashboardEvoImageForTheme(original, "classic", soft)).toBe(original);
  });

  it("uses the matched blue portrait in Soft", () => {
    expect(dashboardEvoImageForTheme(original, "google-dark", soft)).toBe(soft);
  });

  it("returns to the original portrait after switching Soft to Dark", () => {
    expect(
      (["classic", "google-dark", "classic"] as const).map((theme) =>
        dashboardEvoImageForTheme(original, theme, soft),
      ),
    ).toEqual([original, soft, original]);
  });

  it("never substitutes a different Admin portrait without a matched edition", () => {
    const another = "https://cdn.example/dashboard-home-images/desktop/new-portrait.webp";
    expect(dashboardEvoImageForTheme(another, "google-dark", soft)).toBe(another);
  });

  it("keeps the loading state while the Admin image is unavailable", () => {
    expect(dashboardEvoImageForTheme(undefined, "google-dark", soft)).toBeUndefined();
  });
});
