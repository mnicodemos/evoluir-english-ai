import { describe, expect, it } from "vitest";

import {
  nextSessionHeartbeat,
  sessionDurationMinutes,
  type SessionHeartbeatRow,
} from "./sessionHeartbeat";

const userId = "user-1";
const sessionId = "session-1";
const start = new Date("2026-12-15T15:00:00.000Z");

function row(overrides: Partial<SessionHeartbeatRow> = {}): SessionHeartbeatRow {
  return {
    session_id: sessionId,
    started_at: start.toISOString(),
    last_seen_at: start.toISOString(),
    accumulated_seconds: 0,
    ...overrides,
  };
}

describe("nextSessionHeartbeat", () => {
  it("starts a fresh session at zero on the first heartbeat", () => {
    expect(nextSessionHeartbeat(null, userId, sessionId, start)).toEqual({
      user_id: userId,
      session_id: sessionId,
      started_at: start.toISOString(),
      last_seen_at: start.toISOString(),
      accumulated_seconds: 0,
    });
  });

  it("accumulates the gap between heartbeats of the same session", () => {
    const next = nextSessionHeartbeat(
      row({ accumulated_seconds: 90 }),
      userId,
      sessionId,
      new Date(start.getTime() + 30_000),
    );
    expect(next.accumulated_seconds).toBe(120);
    expect(next.started_at).toBe(start.toISOString());
  });

  it("caps a long gap so sleep or a hidden tab does not inflate the session", () => {
    const next = nextSessionHeartbeat(
      row({ accumulated_seconds: 90 }),
      userId,
      sessionId,
      new Date(start.getTime() + 10 * 60_000),
    );
    expect(next.accumulated_seconds).toBe(150);
  });

  it("resets after a long silence even with the same client session id", () => {
    const later = new Date(start.getTime() + 31 * 60_000);
    const next = nextSessionHeartbeat(row({ accumulated_seconds: 600 }), userId, sessionId, later);
    expect(next.accumulated_seconds).toBe(0);
    expect(next.started_at).toBe(later.toISOString());
  });

  it("resets when a new login brings a new session id", () => {
    const next = nextSessionHeartbeat(
      row({ accumulated_seconds: 600 }),
      userId,
      "session-2",
      new Date(start.getTime() + 30_000),
    );
    expect(next.session_id).toBe("session-2");
    expect(next.accumulated_seconds).toBe(0);
  });
});

describe("sessionDurationMinutes", () => {
  it("is null only when nothing was ever tracked", () => {
    expect(sessionDurationMinutes(null)).toBeNull();
    expect(sessionDurationMinutes(undefined)).toBeNull();
  });

  it("reads at least one minute for a tracked session and rounds", () => {
    expect(sessionDurationMinutes(0)).toBe(1);
    expect(sessionDurationMinutes(89)).toBe(1);
    expect(sessionDurationMinutes(150)).toBe(3);
  });
});
