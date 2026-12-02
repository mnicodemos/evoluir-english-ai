-- Scope monthly Reading duplicate prevention to each CEFR level.
-- The same public-domain source excerpt must be reusable for independent
-- adaptations at A1, A2, B1, B2, C1 and C2.
ALTER TABLE public.reading_content_history
  DROP CONSTRAINT IF EXISTS reading_content_history_pkey;

ALTER TABLE public.reading_content_history
  ADD CONSTRAINT reading_content_history_pkey
  PRIMARY KEY (month_start, level, normalized_text);

DROP INDEX IF EXISTS public.reading_content_history_month_level_idx;
CREATE INDEX reading_content_history_month_level_idx
  ON public.reading_content_history (month_start, level, created_at DESC);

NOTIFY pgrst, 'reload schema';
