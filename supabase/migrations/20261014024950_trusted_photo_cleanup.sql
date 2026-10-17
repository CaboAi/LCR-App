BEGIN;

-- Review and apply separately. No Storage bytes are deleted by this migration.
-- Deletion events and their cleanup jobs commit or roll back together.
DO $$ BEGIN
  IF to_regprocedure('lcr_private.app_actor()') IS NULL
    OR to_regclass('public.payments') IS NOT NULL
    OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leases' AND column_name='contract_snapshot')
    OR (SELECT count(*) FROM pg_constraint WHERE contype='f' AND confdeltype='r' AND (
      (conrelid='public.leases'::regclass AND conname IN ('leases_property_id_fkey','leases_renter_id_fkey'))
      OR (conrelid='public.properties'::regclass AND conname='properties_agent_id_fkey')))<>3 THEN
    RAISE EXCEPTION 'Reconciled non-payment schema and parent-deletion guards are required before cleanup rollout';
  END IF;
  IF EXISTS(SELECT 1 FROM lcr_private.lease_signing_settings WHERE demo_enabled) THEN
    RAISE EXCEPTION 'Close the signing gate before cleanup rollout';
  END IF;
END $$;
-- Protect the ID-registry backfill from concurrent creations during installation.
LOCK TABLE auth.users,public.properties IN SHARE ROW EXCLUSIVE MODE;
CREATE POLICY property_deletion_requires_owner ON public.properties AS RESTRICTIVE FOR DELETE TO PUBLIC
  USING(lcr_private.app_actor() AND landlord_id=auth.uid());
CREATE TABLE lcr_private.photo_cleanup_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  property_id uuid,
  bucket text NOT NULL CHECK (bucket IN ('property-photos','avatars')),
  prefix text NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','running','done')),
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  claim_token uuid,
  last_error text CHECK (last_error IS NULL OR last_error='storage_cleanup_failed'),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE(bucket,prefix),
  CHECK ((bucket='property-photos' AND property_id IS NOT NULL
      AND prefix=owner_id::text||'/'||property_id::text||'/')
    OR (bucket='avatars' AND property_id IS NULL AND prefix=owner_id::text||'/'))
);
CREATE INDEX photo_cleanup_ready ON lcr_private.photo_cleanup_jobs(state,available_at,created_at);
CREATE INDEX photo_cleanup_property ON lcr_private.photo_cleanup_jobs(property_id) WHERE property_id IS NOT NULL;
CREATE TABLE lcr_private.account_deletions (
  user_id uuid PRIMARY KEY,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
-- Reserve IDs at creation, not just deletion. The unique key also closes races
-- between an INSERT and an uncommitted DELETE, including older snapshots.
CREATE TABLE lcr_private.used_record_ids (
  kind text NOT NULL CHECK(kind IN ('property','user')),
  record_id uuid NOT NULL,
  PRIMARY KEY(kind,record_id)
);
INSERT INTO lcr_private.used_record_ids SELECT 'property',id FROM public.properties
  UNION ALL SELECT 'user',id FROM auth.users;
ALTER TABLE lcr_private.photo_cleanup_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE lcr_private.account_deletions ENABLE ROW LEVEL SECURITY;
ALTER TABLE lcr_private.used_record_ids ENABLE ROW LEVEL SECURITY;
CREATE POLICY cleanup_jobs_server_only ON lcr_private.photo_cleanup_jobs AS RESTRICTIVE FOR ALL TO PUBLIC USING(false) WITH CHECK(false);
CREATE POLICY account_deletions_server_only ON lcr_private.account_deletions AS RESTRICTIVE FOR ALL TO PUBLIC USING(false) WITH CHECK(false);
CREATE POLICY used_record_ids_server_only ON lcr_private.used_record_ids AS RESTRICTIVE FOR ALL TO PUBLIC USING(false) WITH CHECK(false);
REVOKE ALL ON lcr_private.photo_cleanup_jobs,lcr_private.account_deletions,lcr_private.used_record_ids FROM PUBLIC,anon,authenticated;
GRANT ALL ON lcr_private.photo_cleanup_jobs,lcr_private.account_deletions,lcr_private.used_record_ids TO service_role;

DROP TRIGGER IF EXISTS on_property_deleted_trigger ON public.properties;
DROP FUNCTION IF EXISTS public.on_property_deleted_cleanup();
CREATE FUNCTION lcr_private.enqueue_property_photo_cleanup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  INSERT INTO lcr_private.photo_cleanup_jobs(owner_id,property_id,bucket,prefix)
    VALUES(OLD.landlord_id,OLD.id,'property-photos',OLD.landlord_id::text||'/'||OLD.id::text||'/');
  RETURN OLD;
END $$;
CREATE TRIGGER enqueue_property_photo_cleanup AFTER DELETE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION lcr_private.enqueue_property_photo_cleanup();

CREATE FUNCTION public.account_deletion_allowed(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT p_user_id IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM public.leases l JOIN public.properties p ON p.id=l.property_id
      WHERE l.renter_id=p_user_id OR p.landlord_id=p_user_id OR p.agent_id=p_user_id
        OR l.signed_by=p_user_id OR l.landlord_signed_by=p_user_id
        OR l.contract_snapshot->>'landlord_id'=p_user_id::text)
    AND NOT EXISTS(SELECT 1 FROM public.commissions c WHERE c.agent_id=p_user_id);
$$;

CREATE FUNCTION lcr_private.guard_account_deletion() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  -- Locks serialize new FK references against deletion. Restrictions and detachment
  -- execute inside the Auth deletion transaction, never before an external API call.
  PERFORM 1 FROM public.profiles WHERE id=OLD.id FOR UPDATE;
  PERFORM 1 FROM public.properties WHERE landlord_id=OLD.id OR agent_id=OLD.id ORDER BY id FOR UPDATE;
  IF NOT public.account_deletion_allowed(OLD.id) THEN
    RAISE EXCEPTION USING ERRCODE='23503',MESSAGE='Lease or commission records require retention review before account deletion';
  END IF;
  UPDATE public.properties SET agent_id=NULL WHERE agent_id=OLD.id;
  RETURN OLD;
END $$;
CREATE TRIGGER guard_auth_account_deletion BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION lcr_private.guard_account_deletion();
CREATE TRIGGER guard_profile_account_deletion BEFORE DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION lcr_private.guard_account_deletion();

CREATE FUNCTION lcr_private.record_account_deletion() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  INSERT INTO lcr_private.account_deletions(user_id) VALUES(OLD.id);
  INSERT INTO lcr_private.photo_cleanup_jobs(owner_id,bucket,prefix)
    VALUES(OLD.id,'avatars',OLD.id::text||'/');
  RETURN OLD;
END $$;
CREATE TRIGGER record_account_deletion AFTER DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION lcr_private.record_account_deletion();

-- A tombstone prevents delayed workers from deleting photos of a recreated ID.
CREATE FUNCTION lcr_private.prevent_deleted_id_reuse() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  INSERT INTO lcr_private.used_record_ids(kind,record_id)
    VALUES(CASE WHEN TG_TABLE_SCHEMA='auth' THEN 'user' ELSE 'property' END,NEW.id);
  RETURN NEW;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Record ID is retired or already in use' USING ERRCODE='23505';
END $$;
CREATE TRIGGER prevent_deleted_property_reuse BEFORE INSERT ON public.properties
  FOR EACH ROW EXECUTE FUNCTION lcr_private.prevent_deleted_id_reuse();
CREATE TRIGGER prevent_deleted_auth_reuse BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION lcr_private.prevent_deleted_id_reuse();

CREATE FUNCTION public.claim_photo_cleanup(p_property_id uuid DEFAULT NULL,p_owner_id uuid DEFAULT NULL)
RETURNS TABLE(id uuid,claim_token uuid,bucket text,prefix text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE job_id uuid;
BEGIN
  SELECT j.id INTO job_id FROM lcr_private.photo_cleanup_jobs j
    WHERE ((j.state='pending' AND j.available_at<=clock_timestamp())
      OR (j.state='running' AND j.locked_until<clock_timestamp()))
      AND (p_property_id IS NULL OR j.property_id=p_property_id)
      AND (p_owner_id IS NULL OR j.owner_id=p_owner_id)
      AND ((j.bucket='property-photos' AND NOT EXISTS(SELECT 1 FROM public.properties p WHERE p.id=j.property_id))
        OR (j.bucket='avatars' AND NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=j.owner_id)))
    ORDER BY j.created_at,j.id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF job_id IS NULL THEN RETURN; END IF;
  RETURN QUERY UPDATE lcr_private.photo_cleanup_jobs j
    SET state='running',claim_token=gen_random_uuid(),locked_until=clock_timestamp()+interval '5 minutes',attempts=j.attempts+1
    WHERE j.id=job_id RETURNING j.id,j.claim_token,j.bucket,j.prefix;
END $$;

CREATE FUNCTION public.photo_cleanup_pending(p_property_id uuid DEFAULT NULL,p_owner_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT 1 FROM lcr_private.photo_cleanup_jobs j WHERE j.state<>'done'
    AND (p_property_id IS NULL OR j.property_id=p_property_id)
    AND (p_owner_id IS NULL OR j.owner_id=p_owner_id));
$$;

CREATE FUNCTION public.photo_cleanup_paths(p_job_id uuid,p_claim_token uuid)
RETURNS TABLE(path text) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE job lcr_private.photo_cleanup_jobs%ROWTYPE;
BEGIN
  SELECT * INTO job FROM lcr_private.photo_cleanup_jobs j WHERE j.id=p_job_id
    AND j.claim_token=p_claim_token AND j.state='running' AND j.locked_until>clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cleanup claim unavailable'; END IF;
  RETURN QUERY SELECT o.name FROM storage.objects o
    WHERE o.bucket_id=job.bucket AND starts_with(o.name,job.prefix) ORDER BY o.name LIMIT 200;
END $$;

CREATE FUNCTION public.finish_photo_cleanup(p_job_id uuid,p_claim_token uuid,p_failed boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE job lcr_private.photo_cleanup_jobs%ROWTYPE; remaining boolean;
BEGIN
  SELECT * INTO job FROM lcr_private.photo_cleanup_jobs j WHERE j.id=p_job_id
    AND j.claim_token=p_claim_token AND j.state='running' AND j.locked_until>clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cleanup claim unavailable'; END IF;
  SELECT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id=job.bucket AND starts_with(o.name,job.prefix)) INTO remaining;
  UPDATE lcr_private.photo_cleanup_jobs SET
    state=CASE WHEN NOT remaining AND NOT p_failed THEN 'done' ELSE 'pending' END,
    completed_at=CASE WHEN NOT remaining AND NOT p_failed THEN clock_timestamp() END,
    available_at=clock_timestamp()+CASE WHEN p_failed THEN interval '1 minute' ELSE interval '0 seconds' END,
    claim_token=NULL,locked_until=NULL,last_error=CASE WHEN p_failed THEN 'storage_cleanup_failed' END
    WHERE photo_cleanup_jobs.id=p_job_id;
  RETURN NOT remaining AND NOT p_failed;
END $$;

REVOKE ALL ON FUNCTION lcr_private.enqueue_property_photo_cleanup(),lcr_private.guard_account_deletion(),
  lcr_private.record_account_deletion(),lcr_private.prevent_deleted_id_reuse()
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.account_deletion_allowed(uuid),public.claim_photo_cleanup(uuid,uuid),
  public.photo_cleanup_pending(uuid,uuid),public.photo_cleanup_paths(uuid,uuid),public.finish_photo_cleanup(uuid,uuid,boolean)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.account_deletion_allowed(uuid),public.claim_photo_cleanup(uuid,uuid),
  public.photo_cleanup_pending(uuid,uuid),public.photo_cleanup_paths(uuid,uuid),public.finish_photo_cleanup(uuid,uuid,boolean) TO service_role;
COMMENT ON TABLE lcr_private.photo_cleanup_jobs IS 'Committed deletion outbox and retired-ID tombstones; drain via Storage API, never SQL DELETE on storage.objects. No FK to deleted accounts/listings.';
COMMENT ON TABLE lcr_private.account_deletions IS 'Minimal deletion completion record and retired Auth ID; no email, name or contact data.';
COMMENT ON TABLE lcr_private.used_record_ids IS 'Permanent creation reservations prevent stale cleanup from targeting a reused Auth/listing ID, including concurrent inserts. Never prune during ordinary cleanup.';

COMMIT;
