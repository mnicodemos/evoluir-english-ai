-- PostgREST upsert(onConflict: "provider,provider_subscription_id") needs
-- a non-partial unique index to infer the conflict target. The previous index
-- excluded NULL values with a predicate, which made Stripe subscription upserts
-- fail with "no unique or exclusion constraint matching the ON CONFLICT".
--
-- PostgreSQL UNIQUE indexes already allow multiple rows when either indexed
-- value is NULL, so the full index preserves the intended nullable semantics.
-- Create the replacement first, then remove the partial index. This is safe to
-- re-run and avoids a gap in uniqueness enforcement.
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_provider_ref_key_full
  ON public.subscriptions (provider, provider_subscription_id);

DROP INDEX IF EXISTS public.subscriptions_provider_ref_key;
