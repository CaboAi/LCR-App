-- Public listing photos retain public reads. Writes require current property
-- authority, independently of object uploader metadata and permissive policies.
INSERT INTO storage.buckets (id, name, public)
VALUES ('property-photos', 'property-photos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

CREATE OR REPLACE FUNCTION lcr_private.can_write_property_photo(object_name text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true'
    AND EXISTS (
      SELECT 1 FROM public.properties p
      WHERE split_part(object_name, '/', 1) = p.landlord_id::text
        AND split_part(object_name, '/', 2) = p.id::text
        AND object_name ~ '^[^/]+/[^/]+/[A-Za-z0-9][A-Za-z0-9._-]*$'
        AND (p.landlord_id = auth.uid() OR p.agent_id = auth.uid())
    );
$$;
ALTER FUNCTION lcr_private.can_write_property_photo(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION lcr_private.can_write_property_photo(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION lcr_private.can_write_property_photo(text) TO anon, authenticated;

DROP POLICY IF EXISTS "Public Read" ON storage.objects;
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "Landlord Upload" ON storage.objects;
DROP POLICY IF EXISTS "Landlord Delete" ON storage.objects;
DROP POLICY IF EXISTS "Landlord Manage Own Folder" ON storage.objects;
DROP POLICY IF EXISTS "Public property photo reads" ON storage.objects;
DROP POLICY IF EXISTS "Property authorities can insert photos" ON storage.objects;
DROP POLICY IF EXISTS "Property authorities can update photos" ON storage.objects;
DROP POLICY IF EXISTS "Property authorities can delete photos" ON storage.objects;
DROP POLICY IF EXISTS "Property photo inserts require authority" ON storage.objects;
DROP POLICY IF EXISTS "Property photo updates require authority" ON storage.objects;
DROP POLICY IF EXISTS "Property photo deletes require authority" ON storage.objects;

CREATE POLICY "Public property photo reads"
  ON storage.objects AS PERMISSIVE FOR SELECT TO PUBLIC
  USING (bucket_id = 'property-photos');

-- Signed upload capabilities redeem with elevated Storage writes and cannot
-- track later assignment changes. Allow only reviewed authenticated routes.
CREATE POLICY "Property authorities can insert photos"
  ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'property-photos'
    AND lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.upload', 'object.upload_update', 'object.copy', 'object.move']));
CREATE POLICY "Property photo inserts require authority"
  ON storage.objects AS RESTRICTIVE FOR INSERT TO PUBLIC
  WITH CHECK (bucket_id <> 'property-photos' OR (
    lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.upload', 'object.upload_update', 'object.copy', 'object.move'])));

CREATE POLICY "Property authorities can update photos"
  ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated
  USING (bucket_id = 'property-photos'
    AND lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.upload', 'object.upload_update', 'object.copy', 'object.move']))
  WITH CHECK (bucket_id = 'property-photos'
    AND lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.upload', 'object.upload_update', 'object.copy', 'object.move']));
CREATE POLICY "Property photo updates require authority"
  ON storage.objects AS RESTRICTIVE FOR UPDATE TO PUBLIC
  USING (bucket_id <> 'property-photos' OR (
    lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.upload', 'object.upload_update', 'object.copy', 'object.move'])))
  WITH CHECK (bucket_id <> 'property-photos' OR (
    lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.upload', 'object.upload_update', 'object.copy', 'object.move'])));

CREATE POLICY "Property authorities can delete photos"
  ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated
  USING (bucket_id = 'property-photos'
    AND lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.delete', 'object.delete_many', 'object.move']));
CREATE POLICY "Property photo deletes require authority"
  ON storage.objects AS RESTRICTIVE FOR DELETE TO PUBLIC
  USING (bucket_id <> 'property-photos' OR (
    lcr_private.can_write_property_photo(name)
    AND storage.allow_any_operation(ARRAY['object.delete', 'object.delete_many', 'object.move'])));
