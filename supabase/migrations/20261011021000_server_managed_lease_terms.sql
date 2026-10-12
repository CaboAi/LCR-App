-- Step 6a: client lease writes remain closed until authorized lifecycle operations exist.
ALTER TABLE public.leases ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.leases FROM PUBLIC, anon, authenticated;

-- Explicitly close column privileges too; keep the intended boundary visible.
DO $$
DECLARE columns_sql text;
BEGIN
  SELECT string_agg(format('%I', attname), ', ' ORDER BY attnum) INTO columns_sql
  FROM pg_attribute
  WHERE attrelid = 'public.leases'::regclass AND attnum > 0 AND NOT attisdropped;
  EXECUTE format(
    'REVOKE INSERT (%1$s), UPDATE (%1$s), REFERENCES (%1$s) ON TABLE public.leases FROM PUBLIC, anon, authenticated',
    columns_sql
  );
END $$;

DROP POLICY IF EXISTS "Renters can create lease requests" ON public.leases;
DROP POLICY IF EXISTS "Involved parties can update leases" ON public.leases;
DROP POLICY IF EXISTS "Landlords and agents can delete leases" ON public.leases;
DROP POLICY IF EXISTS "Lease inserts require trusted server" ON public.leases;
DROP POLICY IF EXISTS "Lease updates require trusted server" ON public.leases;
DROP POLICY IF EXISTS "Lease deletes require trusted server" ON public.leases;

-- Restrictive guards survive unrelated permissive policies and restored DML grants.
-- Existing SELECT policies and trusted BYPASSRLS service writes are preserved.
CREATE POLICY "Lease inserts require trusted server"
  ON public.leases AS RESTRICTIVE FOR INSERT TO PUBLIC WITH CHECK (false);
CREATE POLICY "Lease updates require trusted server"
  ON public.leases AS RESTRICTIVE FOR UPDATE TO PUBLIC USING (false) WITH CHECK (false);
CREATE POLICY "Lease deletes require trusted server"
  ON public.leases AS RESTRICTIVE FOR DELETE TO PUBLIC USING (false);

-- Cascading parent deletes bypass child RLS. Require explicit trusted lease cleanup.
ALTER TABLE public.leases
  DROP CONSTRAINT leases_property_id_fkey,
  ADD CONSTRAINT leases_property_id_fkey FOREIGN KEY (property_id)
    REFERENCES public.properties(id) ON DELETE RESTRICT,
  DROP CONSTRAINT leases_renter_id_fkey,
  ADD CONSTRAINT leases_renter_id_fkey FOREIGN KEY (renter_id)
    REFERENCES public.profiles(id) ON DELETE RESTRICT;

CREATE SCHEMA IF NOT EXISTS lcr_private;
REVOKE ALL ON SCHEMA lcr_private FROM PUBLIC;
GRANT USAGE ON SCHEMA lcr_private TO anon, authenticated, service_role;

-- Freeze the authority source even before a lease exists, avoiding a race with creation.
-- This must remain INVOKER: current_user must identify the actual database caller.
CREATE OR REPLACE FUNCTION lcr_private.deny_property_authority_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND (
    OLD.id IS DISTINCT FROM NEW.id
    OR OLD.landlord_id IS DISTINCT FROM NEW.landlord_id
    OR OLD.agent_id IS DISTINCT FROM NEW.agent_id
  ) THEN
    RAISE EXCEPTION 'Property ownership and assignment require a trusted server operation'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
ALTER FUNCTION lcr_private.deny_property_authority_changes() OWNER TO postgres;
REVOKE ALL ON FUNCTION lcr_private.deny_property_authority_changes() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS property_authority_immutable ON public.properties;
CREATE TRIGGER property_authority_immutable
  BEFORE UPDATE ON public.properties FOR EACH ROW
  EXECUTE FUNCTION lcr_private.deny_property_authority_changes();
