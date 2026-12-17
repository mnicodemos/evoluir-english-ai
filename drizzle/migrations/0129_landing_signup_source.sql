-- Completed signups in the public home funnel, by visit source (owner
-- request, 2026-12-17: bio conversion). bump_landing_stat also accepts the
-- 'signup' event, counted once per browser session with the session's
-- source, so Admin -> Retencao shows visit -> "Comecar" click -> signup per
-- channel (e.g. the Instagram bio link). Same privacy shape as 0128: no
-- cookie, no user id, no IP, one number per day, event and source.
-- Idempotent; until it is applied the signup count is simply lost.

CREATE OR REPLACE FUNCTION public.bump_landing_stat(p_event text, p_source text DEFAULT 'direct')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source text := lower(coalesce(nullif(btrim(p_source), ''), 'direct'));
BEGIN
  IF p_event NOT IN ('visit', 'signup_click', 'signup') THEN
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
