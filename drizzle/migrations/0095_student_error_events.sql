CREATE TABLE IF NOT EXISTS public.student_error_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL,
  level text,
  plan text,
  area text NOT NULL,
  screen text NOT NULL,
  action text NOT NULL,
  cause text NOT NULL,
  status integer,
  code text
);
CREATE INDEX IF NOT EXISTS student_error_events_created_at_idx ON public.student_error_events (created_at DESC);
CREATE INDEX IF NOT EXISTS student_error_events_user_id_idx ON public.student_error_events (user_id, created_at DESC);
REVOKE ALL ON public.student_error_events FROM anon, authenticated;
GRANT ALL ON public.student_error_events TO service_role;
ALTER TABLE public.student_error_events ENABLE ROW LEVEL SECURITY;
NOTIFY pgrst, 'reload schema';