import { describe, expect, it } from "vitest";

import { describeServerError, scrubErrorText, serverErrorAlerts } from "./serverErrors";

const now = new Date("2026-10-10T13:00:00Z");

describe("describeServerError", () => {
  it("names the area from the log prefix and keeps the detail", () => {
    expect(describeServerError(["[stripe] failed to process invoice.paid", "boom"])).toEqual({
      area: "Pagamentos (Stripe)",
      message: "[stripe] failed to process invoice.paid · boom",
    });
    expect(describeServerError(["daily-push: admin alert failed", new Error("timeout")])).toEqual({
      area: "Notificações",
      message: "daily-push: admin alert failed · Error: timeout",
    });
  });

  it("classifies invalid server function IDs without exposing the generated identifier", () => {
    expect(
      describeServerError(["Invalid server function ID: 0123456789abcdef0123456789abcdef"]),
    ).toEqual({
      area: "Funções remotas (TanStack)",
      message: "Invalid server function ID: <token>",
    });
  });

  it("files unknown errors under Servidor, first line only", () => {
    const error = new TypeError("Cannot read properties of undefined");
    error.stack = "TypeError: Cannot read properties of undefined\n    at secret.ts:1";
    expect(describeServerError([error])).toEqual({
      area: "Servidor",
      message: "TypeError: Cannot read properties of undefined",
    });
  });

  it("skips what other alerts already measure or what is expected", () => {
    expect(describeServerError(["Gemini attempt 1/2 failed [503] on m: busy"])).toBeNull();
    expect(describeServerError(["Lesson content failed strict validation", "a1-u1"])).toBeNull();
    expect(describeServerError(["FCM send failed [404]: UNREGISTERED"])).toBeNull();
    expect(describeServerError([])).toBeNull();
  });

  it("skips a request the browser gave up on, but not a timeout", () => {
    expect(describeServerError([new Error("aborted")])).toBeNull();
    const abort = new Error("This operation was aborted");
    abort.name = "AbortError";
    expect(describeServerError([abort])).toBeNull();
    const httpAbort = new Error("aborted");
    httpAbort.name = "HTTPError";
    expect(describeServerError([httpAbort])).toBeNull();
    const gone = new Error("The client has disconnected");
    gone.name = "AbortError";
    expect(describeServerError([gone])).toBeNull();
    const timeout = new Error("The operation was aborted due to timeout");
    timeout.name = "TimeoutError";
    expect(describeServerError([timeout])).not.toBeNull();
  });
});

describe("scrubErrorText", () => {
  it("removes emails, ids and tokens", () => {
    const text = scrubErrorText(
      "user ana@mail.com 3f2a1b4c-1111-2222-3333-444455556666 key tok_FAKE0abcdefghijklmnopqrstuvwxyz01234",
    );
    expect(text).toBe("user <email> <id> key <token>");
  });

  it("keeps messages short", () => {
    expect(scrubErrorText("x ".repeat(400)).length).toBeLessThanOrEqual(240);
  });
});

describe("serverErrorAlerts", () => {
  const row = (area: string, created_at: string, message = "m") => ({ area, message, created_at });

  it("is quiet without errors in the last 24 h", () => {
    expect(serverErrorAlerts([row("Servidor", "2026-10-09T10:00:00Z")], now)).toEqual([]);
  });

  it("leaves out stored rows of a student who left mid-request", () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      row("Servidor", `2026-10-10T1${i}:00:00Z`, "AbortError: The client has disconnected"),
    );
    expect(serverErrorAlerts(rows, now)).toEqual([]);
  });

  it("changes the dismissal identity when a new server error is recorded", () => {
    const first = serverErrorAlerts([row("Servidor", "2026-10-10T12:00:00Z", "timeout")], now);
    const second = serverErrorAlerts([row("Servidor", "2026-10-10T12:30:00Z", "timeout")], now);
    expect(first[0]?.title).toBe(second[0]?.title);
    expect(first[0]?.id).not.toBe(second[0]?.id);
  });

  it("sums by area, warns below five and flags five or more as an error", () => {
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => row("Voz (TTS)", `2026-10-10T1${i}:00:00Z`, `v${i}`)),
      row("Servidor", "2026-10-10T09:00:00Z"),
    ];
    const alerts = serverErrorAlerts(rows, now);
    expect(alerts.map((alert) => [alert.level, alert.title])).toEqual([
      ["error", "Voz (TTS): 5 erro(s) no servidor em 24 h"],
      ["warning", "Servidor: 1 erro(s) no servidor em 24 h"],
    ]);
    expect(alerts[0]!.detail).toBe("Último: v4");
  });
});
