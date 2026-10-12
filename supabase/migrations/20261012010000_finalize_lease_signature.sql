ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS signed_by uuid,
  ADD COLUMN IF NOT EXISTS signed_version_id uuid,
  ADD COLUMN IF NOT EXISTS signature_consent_version text,
  ADD COLUMN IF NOT EXISTS signature_language text,
  ADD COLUMN IF NOT EXISTS signature_consented_at timestamptz;

CREATE TABLE IF NOT EXISTS lcr_private.lease_signing_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  demo_enabled boolean NOT NULL DEFAULT false
);
ALTER TABLE lcr_private.lease_signing_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lcr_private.lease_signing_settings FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO lcr_private.lease_signing_settings (singleton, demo_enabled)
  VALUES (true, false) ON CONFLICT (singleton) DO NOTHING;

-- This is demo assent to selected client-generated files, not legal execution.
CREATE OR REPLACE FUNCTION public.finalize_lease_signature(
  p_lease_id uuid, p_version_id uuid, p_consent_version text,
  p_language text, p_accepted boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  lease public.leases%ROWTYPE;
  object record;
  prefix text;
  object_count integer := 0;
  affected integer;
  signed_time timestamptz;
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'authenticated'
    OR auth.role() IS DISTINCT FROM 'authenticated' OR actor IS NULL
    OR (auth.jwt()->>'is_anonymous') = 'true' THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Authentication required';
  END IF;
  PERFORM 1 FROM auth.users u WHERE u.id=actor AND u.is_anonymous IS FALSE
    AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Authentication required';
  END IF;
  IF p_lease_id IS NULL OR p_version_id IS NULL OR p_accepted IS DISTINCT FROM true
    OR p_consent_version IS DISTINCT FROM 'lcr-demo-signature-v1'
    OR p_language IS NULL OR p_language NOT IN ('en','es') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid signing request';
  END IF;
  PERFORM 1 FROM lcr_private.lease_signing_settings WHERE singleton AND demo_enabled FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT503', MESSAGE = 'Lease signing is disabled';
  END IF;
  SELECT l.* INTO lease FROM public.leases l WHERE l.id=p_lease_id AND l.renter_id=actor FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Lease unavailable';
  END IF;
  prefix:=p_lease_id::text||'/versions/'||p_version_id::text||'/';
  IF lease.status='signed' AND lease.signed_by=actor AND lease.signed_version_id=p_version_id
    AND lease.signature_consent_version=p_consent_version AND lease.signature_language=p_language
    AND lease.signed_at IS NOT NULL AND lease.signature_consented_at=lease.signed_at
    AND lease.signature_url=prefix||'signature.png' AND lease.document_url=prefix||'lease-signed.pdf' THEN
    RETURN jsonb_build_object('lease_id',lease.id,'version_id',lease.signed_version_id,'status','signed','signed_at',lease.signed_at);
  END IF;
  IF lease.status IS DISTINCT FROM 'sent_for_signature' OR lease.signed_at IS NOT NULL
    OR lease.signature_url IS NOT NULL OR lease.document_url IS NOT NULL OR lease.signed_by IS NOT NULL
    OR lease.signed_version_id IS NOT NULL OR lease.signature_consent_version IS NOT NULL
    OR lease.signature_language IS NOT NULL OR lease.signature_consented_at IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Lease cannot be signed';
  END IF;
  FOR object IN SELECT o.name,o.owner_id,o.metadata,o.archived_at,o.is_delete_marker FROM storage.objects o
    WHERE o.bucket_id='leases' AND o.name IN (prefix||'signature.png',prefix||'lease-signed.pdf')
    ORDER BY o.name FOR SHARE LOOP
    IF object.owner_id IS DISTINCT FROM actor::text OR object.archived_at IS NOT NULL
      OR object.is_delete_marker IS DISTINCT FROM false
      OR object.metadata->>'mimetype' IS DISTINCT FROM
        (CASE WHEN object.name=prefix||'signature.png' THEN 'image/png' ELSE 'application/pdf' END)
      OR jsonb_typeof(object.metadata->'size') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Signing documents unavailable';
    END IF;
    IF (object.metadata->>'size')::numeric < 1 OR (object.metadata->>'size')::numeric >
      (CASE WHEN object.name=prefix||'signature.png' THEN 1048576 ELSE 20971520 END) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Signing documents unavailable';
    END IF;
    object_count:=object_count+1;
  END LOOP;
  IF object_count<>2 THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Signing documents unavailable';
  END IF;
  signed_time:=clock_timestamp();
  UPDATE public.leases SET signature_url=prefix||'signature.png',document_url=prefix||'lease-signed.pdf',
    signed_by=actor,signed_version_id=p_version_id,signature_consent_version=p_consent_version,
    signature_language=p_language,signature_consented_at=signed_time,signed_at=signed_time,
    updated_at=signed_time,status='signed'
    WHERE id=p_lease_id AND renter_id=actor AND status='sent_for_signature';
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Lease cannot be signed';
  END IF;
  RETURN jsonb_build_object('lease_id',p_lease_id,'version_id',p_version_id,'status','signed','signed_at',signed_time);
END;
$$;
ALTER FUNCTION public.finalize_lease_signature(uuid, uuid, text, text, boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.finalize_lease_signature(uuid, uuid, text, text, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.finalize_lease_signature(uuid, uuid, text, text, boolean) TO authenticated;
