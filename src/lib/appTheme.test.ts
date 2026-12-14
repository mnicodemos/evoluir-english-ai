import { describe, expect, it } from "vitest";

import {
  APP_THEME_STORAGE_KEY,
  DEFAULT_APP_THEME,
  appThemeBootstrapScript,
  appThemeColor,
  resolveAppTheme,
} from "./appTheme";

describe("app theme browser chrome", () => {
  it("restores the original Dark background", () => {
    expect(appThemeColor("classic")).toBe("#02060a");
  });

  it("uses graphite only for Soft", () => {
    expect(appThemeColor("google-dark")).toBe("#202124");
  });

  it("restores Dark after switching from Soft", () => {
    expect(
      ["classic", "google-dark", "classic"].map((theme) =>
        appThemeColor(theme === "google-dark" ? "google-dark" : "classic"),
      ),
    ).toEqual(["#02060a", "#202124", "#02060a"]);
  });
});
describe("app theme follows the account", () => {
  it("shows the default theme while signed out, whatever the device kept", () => {
    expect(
      resolveAppTheme({ signedIn: false, account: "google-dark", device: "google-dark" }),
    ).toEqual({
      theme: DEFAULT_APP_THEME,
      adopt: false,
    });
  });

  it("applies the account's theme on any device", () => {
    expect(resolveAppTheme({ signedIn: true, account: "google-dark", device: null }).theme).toBe(
      "google-dark",
    );
    expect(
      resolveAppTheme({ signedIn: true, account: "classic", device: "google-dark" }).theme,
    ).toBe("classic");
  });

  it("adopts a Soft choice made on the device before themes were saved to the account", () => {
    expect(resolveAppTheme({ signedIn: true, account: null, device: "google-dark" })).toEqual({
      theme: "google-dark",
      adopt: true,
    });
    expect(resolveAppTheme({ signedIn: true, account: null, device: null })).toEqual({
      theme: "classic",
      adopt: false,
    });
  });

  it("builds the early script from the provider's key and colours", () => {
    const script = appThemeBootstrapScript();
    expect(script).toContain(APP_THEME_STORAGE_KEY);
    expect(script).toContain(appThemeColor("google-dark"));
    expect(script).toContain(appThemeColor("classic"));
  });
});
