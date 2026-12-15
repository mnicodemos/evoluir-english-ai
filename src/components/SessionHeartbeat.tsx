import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import { SESSION_HEARTBEAT_MS } from "@/lib/sessionHeartbeat";
import { recordSessionHeartbeat } from "@/lib/sessionHeartbeat.functions";

const STORAGE_KEY = "evoluir-session-heartbeat";

type StoredSession = { userId: string; sessionId: string };

function storedSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    return parsed.userId && parsed.sessionId
      ? { userId: parsed.userId, sessionId: parsed.sessionId }
      : null;
  } catch {
    return null;
  }
}

function sessionIdFor(userId: string, rotate: boolean) {
  const stored = storedSession();
  if (!rotate && stored?.userId === userId) return stored.sessionId;
  const sessionId = crypto.randomUUID();
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, sessionId }));
  } catch {
    // Private mode without storage: this tab still heartbeats its own id.
  }
  return sessionId;
}

/**
 * Keeps the Admin "Time in last login" column measured: one heartbeat on
 * sign-in, then every 30 s while the page is visible, plus a last one when
 * the tab is hidden or closed. Renders nothing and never surfaces errors.
 */
export function SessionHeartbeat() {
  useEffect(() => {
    let timer: number | null = null;
    let current: StoredSession | null = null;

    const beat = () => {
      if (!current || document.visibilityState !== "visible") return;
      void recordSessionHeartbeat({ data: { sessionId: current.sessionId } }).catch(
        () => undefined,
      );
    };
    const stop = () => {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
      current = null;
    };
    const start = (userId: string, rotate: boolean) => {
      if (current?.userId === userId && !rotate) return;
      stop();
      current = { userId, sessionId: sessionIdFor(userId, rotate) };
      beat();
      timer = window.setInterval(beat, SESSION_HEARTBEAT_MS);
    };
    const onVisibility = () => {
      // A final beat on hide keeps the stored duration close to real even
      // when the student just closes the tab instead of signing out.
      if (document.visibilityState === "hidden" && current) {
        void recordSessionHeartbeat({ data: { sessionId: current.sessionId } }).catch(
          () => undefined,
        );
      } else {
        beat();
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      const userId = data.session?.user.id;
      if (userId) start(userId, false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userId = session?.user.id;
      if (event === "SIGNED_IN" && userId) start(userId, true);
      else if (event === "SIGNED_OUT") stop();
      else if (userId) start(userId, false);
    });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onVisibility);
    return () => {
      stop();
      data.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onVisibility);
    };
  }, []);

  return null;
}
