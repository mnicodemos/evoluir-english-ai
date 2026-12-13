CREATE TABLE IF NOT EXISTS public.funnel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('checkout_click')),
  plan text CHECK (plan IS NULL OR plan IN ('monthly','yearly')),
  level text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.funnel_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.funnel_events FROM anon, authenticated;
GRANT ALL ON public.funnel_events TO service_role;
CREATE INDEX IF NOT EXISTS funnel_events_created_idx ON public.funnel_events (created_at DESC);
CREATE INDEX IF NOT EXISTS funnel_events_user_idx ON public.funnel_events (user_id, created_at DESC);
NOTIFY pgrst, 'reload schema';