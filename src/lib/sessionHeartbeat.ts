// Session-duration tracking for Admin → Alunos → Student activity
// ("Time in last login"). The column used to be hardcoded null in
// listRegisteredUsers, so it always read "Not tracked yet" even for
// accounts in use (owner report, 2026-12-15). The browser now sends a
// heartbeat every 30 s while signed in and visible; the server accumulates
// only the gaps between heartbeats, capped, so a tab left open overnight or
// a machine asleep never inflates the session.

export const SESSION_HEARTBEAT_MS = 30_000;
/** A gap longer than this between heartbeats counts only this much. */
export const SESSION_GAP_CAP_SECONDS = 60;
/** Silence longer than this starts a new session, whatever the client id. */
export const SESSION_IDLE_RESET_SECONDS = 30 * 60;

export type SessionHeartbeatRow = {
  session_id: string;
  started_at: string;
  last_seen_at: string;
  accumulated_seconds: number;
};

export type SessionHeartbeatState = SessionHeartbeatRow & { user_id: string };

/**
 * Next stored state for one heartbeat. A different client session id, or a
 * long silence, starts a fresh session at zero; otherwise the elapsed gap
 * (capped) is added to the accumulated time.
 */
export function nextSessionHeartbeat(
  existing: SessionHeartbeatRow | null,
  userId: string,
  sessionId: string,
  now: Date,
): SessionHeartbeatState {
  const nowIso = now.toISOString();
  if (!existing || existing.session_id !== sessionId) {
    return {
      user_id: userId,
      session_id: sessionId,
      started_at: nowIso,
      last_seen_at: nowIso,
      accumulated_seconds: 0,
    };
  }
  const gapSeconds = Math.max(
    0,
    Math.round((now.getTime() - Date.parse(existing.last_seen_at)) / 1000),
  );
  if (gapSeconds > SESSION_IDLE_RESET_SECONDS) {
    return {
      user_id: userId,
      session_id: sessionId,
      started_at: nowIso,
      last_seen_at: nowIso,
      accumulated_seconds: 0,
    };
  }
  return {
    user_id: userId,
    session_id: sessionId,
    started_at: existing.started_at,
    last_seen_at: nowIso,
    accumulated_seconds:
      existing.accumulated_seconds + Math.min(gapSeconds, SESSION_GAP_CAP_SECONDS),
  };
}

/** Whole minutes for the Admin column; a tracked session reads at least 1. */
export function sessionDurationMinutes(accumulatedSeconds: number | null | undefined) {
  if (accumulatedSeconds == null || !Number.isFinite(accumulatedSeconds)) return null;
  return Math.max(1, Math.round(accumulatedSeconds / 60));
}
