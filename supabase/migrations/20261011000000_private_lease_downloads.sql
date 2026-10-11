ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS signature_url text,
  ADD COLUMN IF NOT EXISTS document_url text;

INSERT INTO storage.buckets (id, name, public)
VALUES ('leases', 'leases', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE SCHEMA IF NOT EXISTS lcr_private;
REVOKE ALL ON SCHEMA lcr_private FROM PUBLIC;
GRANT USAGE ON SCHEMA lcr_private TO anon, authenticated;

-- Storage must check membership even when clients cannot read parent tables.
CREATE OR REPLACE FUNCTION lcr_private.can_read_lease_object(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true'
    AND EXISTS (
      SELECT 1
      FROM public.leases l
      JOIN public.properties p ON p.id = l.property_id
      WHERE object_name IN (
        l.id::text || '/signature.png',
        l.id::text || '/lease-signed.pdf'
      )
      AND (l.renter_id = auth.uid() OR p.landlord_id = auth.uid() OR p.agent_id = auth.uid())
    );
$$;
ALTER FUNCTION lcr_private.can_read_lease_object(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION lcr_private.can_read_lease_object(text) FROM PUBLIC, anon, authenticated;
-- Anonymous callers get only a false membership result; no actor is supplied.
GRANT EXECUTE ON FUNCTION lcr_private.can_read_lease_object(text) TO anon, authenticated;

DROP POLICY IF EXISTS "Authenticated users can read lease documents" ON storage.objects;
DROP POLICY IF EXISTS "Lease participants can read documents" ON storage.objects;
DROP POLICY IF EXISTS "Lease document reads require participation" ON storage.objects;

CREATE POLICY "Lease participants can read documents"
  ON storage.objects AS PERMISSIVE FOR SELECT TO authenticated
  USING (bucket_id = 'leases' AND lcr_private.can_read_lease_object(name));

-- An unrelated permissive SELECT/ALL policy cannot reopen this bucket.
CREATE POLICY "Lease document reads require participation"
  ON storage.objects AS RESTRICTIVE FOR SELECT TO PUBLIC
  USING (bucket_id <> 'leases' OR lcr_private.can_read_lease_object(name));

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'leases' AND public = false) THEN
    RAISE EXCEPTION 'Lease bucket must be private';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Lease document reads require participation'
      AND permissive = 'RESTRICTIVE' AND cmd = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'Lease read restriction is missing';
  END IF;
END $$;
