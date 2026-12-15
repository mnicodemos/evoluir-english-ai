-- Session-duration tracking for Admin -> Alunos -> Student activity
-- ("Time in last login"). The column was hardcoded null in
-- listRegisteredUsers, so it always read "Not tracked yet" even for
-- accounts in use (owner report, 2026-12-15). The browser sends a
-- heartbeat every 30 s while signed in and visible; the server
-- accumulates the capped gaps between heartbeats in this table.
-- One row per user: the latest session only.
CREATE TABLE IF NOT EXISTS public.user_session_heartbeats (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  accumulated_seconds integer NOT NULL DEFAULT 0 CHECK (accumulated_seconds >= 0)
);
ALTER TABLE public.user_session_heartbeats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_session_heartbeats FROM anon, authenticated;
GRANT ALL ON public.user_session_heartbeats TO service_role;
NOTIFY pgrst, 'reload schema';
