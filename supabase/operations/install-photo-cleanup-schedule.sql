-- Separate, reviewed operator step after the core migration and function deploy.
-- Provision the same random >=32-character secret in Edge Function Secrets as
-- PHOTO_CLEANUP_SECRET and in Vault as photo_cleanup_secret. Add the target base
-- URL to Vault as photo_cleanup_project_url. No credentials belong in this file.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

CREATE OR REPLACE FUNCTION lcr_private.dispatch_photo_cleanup() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE base_url text; worker_secret text; request_id bigint;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM lcr_private.photo_cleanup_jobs
    WHERE (state='pending' AND available_at<=clock_timestamp())
      OR (state='running' AND locked_until<clock_timestamp())) THEN RETURN NULL; END IF;
  SELECT decrypted_secret INTO STRICT base_url FROM vault.decrypted_secrets WHERE name='photo_cleanup_project_url';
  SELECT decrypted_secret INTO STRICT worker_secret FROM vault.decrypted_secrets WHERE name='photo_cleanup_secret';
  IF base_url IS DISTINCT FROM 'https://kcabxjlytexswalqdvut.supabase.co'
    OR worker_secret IS NULL OR length(worker_secret)<32 THEN
    RAISE EXCEPTION 'Photo cleanup dispatcher configuration is invalid';
  END IF;
  SELECT net.http_post(
    url:=base_url||'/functions/v1/delete-property-photos',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||worker_secret),
    body:='{}'::jsonb,timeout_milliseconds:=10000
  ) INTO request_id;
  RETURN request_id;
END $$;
REVOKE ALL ON FUNCTION lcr_private.dispatch_photo_cleanup() FROM PUBLIC,anon,authenticated,service_role;

DO $$
BEGIN
  IF to_regclass('lcr_private.photo_cleanup_jobs') IS NULL THEN RAISE EXCEPTION 'Apply the core cleanup migration first'; END IF;
  IF (SELECT count(*) FROM vault.decrypted_secrets WHERE name='photo_cleanup_project_url'
      AND decrypted_secret='https://kcabxjlytexswalqdvut.supabase.co')<>1
    OR (SELECT count(*) FROM vault.decrypted_secrets WHERE name='photo_cleanup_secret' AND length(decrypted_secret)>=32)<>1 THEN
    RAISE EXCEPTION 'Provision and verify the two Vault settings before scheduling';
  END IF;
  IF EXISTS(SELECT 1 FROM cron.job WHERE jobname='lcr-photo-cleanup') THEN
    PERFORM cron.unschedule('lcr-photo-cleanup');
  END IF;
  PERFORM cron.schedule('lcr-photo-cleanup','* * * * *','SELECT lcr_private.dispatch_photo_cleanup()');
END $$;
COMMIT;
