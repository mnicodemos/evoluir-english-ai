import { describe, expect, it } from "vitest";

import { appThemeColor } from "./appTheme";

describe("app theme browser chrome", () => {
  it("restores the original Dark background", () => {
    expect(appThemeColor("classic")).toBe("#02060a");
  });

  it("uses graphite only for Soft", () => {
    expect(appThemeColor("google-dark")).toBe("#202124");
  });

  it("restores Dark after switching from Soft", () => {
    expect(["classic", "google-dark", "classic"].map((theme) =>
      appThemeColor(theme === "google-dark" ? "google-dark" : "classic"),
    )).toEqual(["#02060a", "#202124", "#02060a"]);
  });
});