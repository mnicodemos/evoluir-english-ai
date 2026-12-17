-- Public home funnel by visit source (owner request, 2026-12-17: measure the
-- bio link). landing_daily_stats gains a source column (utm_source / ref /
-- src of the landing address, e.g. ?utm_source=instagram on the bio link),
-- reduced server-side to a fixed allowlist: no cookie, no user id, no IP,
-- one number per day, event and source, as the Privacy Policy promises.
-- Rows counted before this migration read as 'direct'. Idempotent.

ALTER TABLE public.landing_daily_stats
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'direct';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'landing_daily_stats_source_check'
      AND conrelid = 'public.landing_daily_stats'::regclass
  ) THEN
    ALTER TABLE public.landing_daily_stats
      ADD CONSTRAINT landing_daily_stats_source_check
      CHECK (source IN ('direct', 'instagram', 'threads', 'tiktok', 'youtube',
                        'facebook', 'whatsapp', 'linkedin', 'google', 'x',
                        'email', 'other'));
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'landing_daily_stats_pkey'
      AND conrelid = 'public.landing_daily_stats'::regclass
      AND pg_get_constraintdef(oid) NOT LIKE '%source%'
  ) THEN
    ALTER TABLE public.landing_daily_stats DROP CONSTRAINT landing_daily_stats_pkey;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'landing_daily_stats_pkey'
      AND conrelid = 'public.landing_daily_stats'::regclass
  ) THEN
    ALTER TABLE public.landing_daily_stats
      ADD CONSTRAINT landing_daily_stats_pkey PRIMARY KEY (day, event, source);
  END IF;
END $$;

-- One function only, with a default source, so old pages calling with just
-- p_event keep counting (as 'direct') and new pages can name the source.
DROP FUNCTION IF EXISTS public.bump_landing_stat(text);

CREATE OR REPLACE FUNCTION public.bump_landing_stat(p_event text, p_source text DEFAULT 'direct')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source text := lower(coalesce(nullif(btrim(p_source), ''), 'direct'));
BEGIN
  IF p_event NOT IN ('visit', 'signup_click') THEN
    RETURN;
  END IF;
  IF v_source NOT IN ('direct', 'instagram', 'threads', 'tiktok', 'youtube',
                      'facebook', 'whatsapp', 'linkedin', 'google', 'x',
                      'email', 'other') THEN
    v_source := 'other';
  END IF;
  INSERT INTO public.landing_daily_stats (day, event, source, count)
  VALUES ((now() AT TIME ZONE 'America/Sao_Paulo')::date, p_event, v_source, 1)
  ON CONFLICT (day, event, source)
  DO UPDATE SET count = public.landing_daily_stats.count + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_landing_stat(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bump_landing_stat(text, text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
