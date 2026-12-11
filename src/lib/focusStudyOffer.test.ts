import { describe, expect, it, vi } from "vitest";
import {
  announceStudyInteraction,
  canStartOfferedFocus,
  createFocusOfferGate,
  isStudyInteraction,
  STUDY_STARTED_EVENT,
} from "./focusStudyOffer";

describe("Focus study invitation", () => {
  it("offers once per student and day, including when declined", () => {
    const store = new Map<string, string>();
    const claim = createFocusOfferGate(
      (k) => store.get(k) ?? null,
      (k, v) => {
        store.set(k, v);
      },
    );
    expect(claim("student", { phase: "idle" }, "2026-11-02")).toBe(true);
    expect(claim("student", { phase: "idle" }, "2026-11-02")).toBe(false);
    expect(claim("other", { phase: "idle" }, "2026-11-02")).toBe(true);
    expect(claim("student", { phase: "idle" }, "2026-11-03")).toBe(true);
    const reloaded = createFocusOfferGate((k) => store.get(k) ?? null, vi.fn());
    expect(reloaded("student", { phase: "idle" }, "2026-11-03")).toBe(false);
  });

  it.each(["focus", "break"] as const)("never replaces a running or paused %s phase", (phase) => {
    expect(canStartOfferedFocus({ phase })).toBe(false);
    expect(createFocusOfferGate(() => null, vi.fn())("student", { phase })).toBe(false);
  });

  it("requires a student and remembers the offer when storage is unavailable", () => {
    const claim = createFocusOfferGate(() => null, vi.fn());
    expect(claim(undefined, { phase: "idle" })).toBe(false);
    expect(claim("student", { phase: "idle" })).toBe(true);
    expect(claim("student", { phase: "idle" })).toBe(false);
  });

  it("announces a real study interaction from the main content", () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { dispatchEvent });
    const main = {
      closest: (selector: string) => (selector === "main" ? {} : null),
    } as unknown as Element;
    announceStudyInteraction(main, "reading");
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(dispatchEvent.mock.calls[0]?.[0]).toBeInstanceOf(Event);
    vi.unstubAllGlobals();
  });

  it("requires study content, not navigation or header controls", () => {
    const target = (inMain: boolean, excluded: boolean) =>
      ({
        closest: (selector: string) =>
          selector === "main" ? (inMain ? {} : null) : excluded ? {} : null,
      }) as unknown as Element;
    expect(isStudyInteraction(null)).toBe(false);
    expect(isStudyInteraction(target(false, false))).toBe(false);
    expect(isStudyInteraction(target(true, true))).toBe(false);
    expect(isStudyInteraction(target(true, false))).toBe(true);
  });
});

describe("Not now silences the Focus invitation for the session", () => {
  it("stays declined on every screen until the student switches it on again", async () => {
    const { allowFocusInvitationAgain, declineFocusInvitation, focusInvitationDeclined } =
      await import("./focusStudyOffer");
    expect(focusInvitationDeclined()).toBe(false);
    declineFocusInvitation();
    expect(focusInvitationDeclined()).toBe(true);
    // No account in the key: a sign-out and another sign-in keep it declined.
    expect(focusInvitationDeclined()).toBe(true);
    allowFocusInvitationAgain();
    expect(focusInvitationDeclined()).toBe(false);
  });
});
