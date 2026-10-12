CREATE OR REPLACE FUNCTION lcr_private.can_upload_lease_object(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true'
    AND EXISTS (
      SELECT 1 FROM public.leases l
      WHERE l.renter_id = auth.uid() AND l.status = 'sent_for_signature'
        AND object_name ~ ('^' || l.id::text || '/versions/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(signature[.]png|lease-signed[.]pdf)$')
    );
$$;
ALTER FUNCTION lcr_private.can_upload_lease_object(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION lcr_private.can_upload_lease_object(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION lcr_private.can_upload_lease_object(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION lcr_private.can_read_lease_object(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true'
    AND EXISTS (
      SELECT 1 FROM public.leases l JOIN public.properties p ON p.id = l.property_id
      WHERE (object_name IN (l.id::text || '/signature.png', l.id::text || '/lease-signed.pdf')
        OR object_name ~ ('^' || l.id::text || '/versions/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(signature[.]png|lease-signed[.]pdf)$'))
      AND (l.renter_id = auth.uid() OR p.landlord_id = auth.uid() OR p.agent_id = auth.uid())
    );
$$;
ALTER FUNCTION lcr_private.can_read_lease_object(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION lcr_private.can_read_lease_object(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION lcr_private.can_read_lease_object(text) TO anon, authenticated;

DROP POLICY IF EXISTS "Authenticated users can upload lease documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update lease documents" ON storage.objects;
DROP POLICY IF EXISTS "Renters can upload lease versions" ON storage.objects;
DROP POLICY IF EXISTS "Lease uploads require renter and standard upload" ON storage.objects;
DROP POLICY IF EXISTS "Lease objects cannot be updated by clients" ON storage.objects;
DROP POLICY IF EXISTS "Lease objects cannot be deleted by clients" ON storage.objects;

CREATE POLICY "Renters can upload lease versions"
  ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'leases' AND lcr_private.can_upload_lease_object(name)
    AND storage.allow_only_operation('object.upload'));

-- Signed upload capabilities use elevated writes; only the app's JWT route is allowed.
CREATE POLICY "Lease uploads require renter and standard upload"
  ON storage.objects AS RESTRICTIVE FOR INSERT TO PUBLIC
  WITH CHECK (bucket_id <> 'leases' OR (lcr_private.can_upload_lease_object(name)
    AND storage.allow_only_operation('object.upload')));

-- Immutable from insertion, independently of the mutable lease lifecycle.
CREATE POLICY "Lease objects cannot be updated by clients"
  ON storage.objects AS RESTRICTIVE FOR UPDATE TO PUBLIC
  USING (bucket_id <> 'leases') WITH CHECK (bucket_id <> 'leases');

CREATE POLICY "Lease objects cannot be deleted by clients"
  ON storage.objects AS RESTRICTIVE FOR DELETE TO PUBLIC
  USING (bucket_id <> 'leases');
