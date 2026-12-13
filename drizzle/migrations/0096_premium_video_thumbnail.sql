ALTER TABLE public.premium_level_videos ADD COLUMN IF NOT EXISTS thumbnail_url text;
NOTIFY pgrst, 'reload schema';