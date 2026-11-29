-- Monthly uniqueness registry shared by EVO originals and public-domain adaptations.
-- Backfill existing daily/variant readings so the current month is protected
-- immediately after migration. Content is shared by CEFR level, not by user.
CREATE TABLE IF NOT EXISTS public.reading_content_history (
  month_start date NOT NULL,
  level text NOT NULL CHECK (level IN ('a1', 'a2', 'b1', 'b2', 'c1', 'c2')),
  title text NOT NULL,
  normalized_text text NOT NULL,
  source_key text NOT NULL DEFAULT 'legacy',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (month_start, level, normalized_text)
);

ALTER TABLE public.reading_content_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reading_content_history FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.reading_content_history TO service_role;

INSERT INTO public.reading_content_history (month_start, level, title, normalized_text, source_key)
SELECT date_trunc('month', day)::date, level, content->>'title',
       lower(regexp_replace(regexp_replace(trim(content->>'text'), '[^a-zA-Z0-9]+', ' ', 'g'), '[[:space:]]+', ' ', 'g')),
       'legacy:daily'
FROM public.daily_readings
WHERE nullif(trim(content->>'text'), '') IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO public.reading_content_history (month_start, level, title, normalized_text, source_key)
SELECT date_trunc('month', day)::date, level, content->>'title',
       lower(regexp_replace(regexp_replace(trim(content->>'text'), '[^a-zA-Z0-9]+', ' ', 'g'), '[[:space:]]+', ' ', 'g')),
       'legacy:variant:' || category || ':' || style
FROM public.daily_reading_variants
WHERE nullif(trim(content->>'text'), '') IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS reading_content_history_month_level_idx
  ON public.reading_content_history (month_start, level, created_at DESC);
NOTIFY pgrst, 'reload schema';
