-- Trace each daily-push HTTP attempt, including authentication failures.
-- The schedule expressions and job times remain unchanged.
CREATE TABLE IF NOT EXISTS public.push_cron_attempts (
  request_id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  requested_kind text NOT NULL DEFAULT 'word',
  resolved_kind text,
  status text NOT NULL DEFAULT 'received',
  http_status integer,
  devices integer NOT NULL DEFAULT 0,
  sent integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  error text,
  duration_ms integer
);

CREATE INDEX IF NOT EXISTS push_cron_attempts_created_at_idx
  ON public.push_cron_attempts (created_at DESC);

ALTER TABLE public.push_cron_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_cron_attempts FROM anon, authenticated;
GRANT ALL ON public.push_cron_attempts TO service_role;

-- Preserve the existing daily schedule, endpoint, body, key and timeout;
-- add only a per-request correlation ID that the endpoint persists.
SELECT cron.alter_job(
  job_id := (SELECT jobid FROM cron.job WHERE jobname = 'daily-push-word'),
  command := $cmd$
    SELECT net.http_post(
      url := 'https://project--7ebcd4f0-8a39-476b-b592-5d7dcbafe131.lovable.app/api/public/cron/daily-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT key FROM public.push_cron_key WHERE id = 1),
        'X-Cron-Attempt-Id', gen_random_uuid()::text
      ),
      body := '{"kind":"word"}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cmd$
) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily-push-word');

SELECT cron.alter_job(
  job_id := (SELECT jobid FROM cron.job WHERE jobname = 'daily-push-reminder'),
  command := $cmd$
    SELECT net.http_post(
      url := 'https://project--7ebcd4f0-8a39-476b-b592-5d7dcbafe131.lovable.app/api/public/cron/daily-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT key FROM public.push_cron_key WHERE id = 1),
        'X-Cron-Attempt-Id', gen_random_uuid()::text
      ),
      body := '{"kind":"reminder"}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cmd$
) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily-push-reminder');

NOTIFY pgrst, 'reload schema';
