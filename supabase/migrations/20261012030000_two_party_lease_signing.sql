-- Review and apply manually. Existing signed documents need a reviewed reissue,
-- because the new draft removes collection terms and requires a personal signature.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.leases WHERE status IN ('signed','active')) THEN
    RAISE EXCEPTION 'Review and reissue existing signed/active leases before enabling two-party signing';
  END IF;
END $$;

ALTER TABLE public.leases
  ADD COLUMN contract_snapshot jsonb,
  ADD COLUMN landlord_signed_by uuid,
  ADD COLUMN landlord_signed_version_id uuid,
  ADD COLUMN landlord_signed_at timestamptz,
  ADD COLUMN landlord_signature_url text,
  ADD COLUMN landlord_document_url text,
  ADD COLUMN landlord_signature_consent_version text,
  ADD COLUMN landlord_signature_language text;

-- Both signatures must render the same party names and property description,
-- even if a profile or listing is edited between signing sessions.
CREATE FUNCTION lcr_private.capture_lease_contract_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  SELECT jsonb_build_object('landlord_id',p.landlord_id,'landlordName',COALESCE(owner.full_name,''),
    'renterName',COALESCE(renter.full_name,''),'propertyAddress',p.address,'propertyCity',p.city)
    INTO NEW.contract_snapshot FROM public.properties p
    JOIN public.profiles owner ON owner.id=p.landlord_id
    JOIN public.profiles renter ON renter.id=NEW.renter_id WHERE p.id=NEW.property_id;
  IF NEW.contract_snapshot IS NULL THEN RAISE EXCEPTION 'Contract parties unavailable'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION lcr_private.capture_lease_contract_snapshot() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER capture_lease_contract_snapshot BEFORE INSERT ON public.leases
  FOR EACH ROW EXECUTE FUNCTION lcr_private.capture_lease_contract_snapshot();
UPDATE public.leases l SET contract_snapshot=jsonb_build_object('landlord_id',p.landlord_id,
  'landlordName',COALESCE(owner.full_name,''),'renterName',COALESCE(renter.full_name,''),
  'propertyAddress',p.address,'propertyCity',p.city)
  FROM public.properties p,public.profiles owner,public.profiles renter
  WHERE p.id=l.property_id AND owner.id=p.landlord_id AND renter.id=l.renter_id;

ALTER TABLE public.leases ADD CONSTRAINT leases_active_requires_both_signatures
  CHECK (status <> 'active' OR (
    signed_at IS NOT NULL AND signed_by IS NOT NULL AND signed_by = renter_id AND signed_version_id IS NOT NULL
    AND landlord_signed_at IS NOT NULL AND landlord_signed_by IS NOT NULL
    AND landlord_signed_by <> renter_id AND landlord_signed_version_id IS NOT NULL
    AND landlord_signature_url IS NOT NULL AND landlord_document_url IS NOT NULL
  ));

CREATE OR REPLACE FUNCTION lcr_private.can_upload_lease_object(object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND (auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'
    AND EXISTS (
      SELECT 1 FROM public.leases l JOIN public.properties p ON p.id=l.property_id
      WHERE ((l.renter_id=auth.uid() AND l.status='sent_for_signature' AND l.signed_at IS NULL)
        OR (p.landlord_id=auth.uid() AND l.renter_id<>auth.uid() AND l.status='signed'
          AND l.signed_at IS NOT NULL AND l.landlord_signed_at IS NULL))
        AND object_name ~ ('^'||l.id::text||'/versions/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(signature[.]png|lease-signed[.]pdf)$')
    );
$$;
ALTER FUNCTION lcr_private.can_upload_lease_object(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION lcr_private.can_upload_lease_object(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION lcr_private.can_upload_lease_object(text) TO anon, authenticated;

-- Keep standard JWT uploads, immutable objects and private participant reads.
-- The signature canvas and demo-only signing gate remain unchanged.
CREATE OR REPLACE FUNCTION public.finalize_lease_signature(
  p_lease_id uuid, p_version_id uuid, p_consent_version text,
  p_language text, p_accepted boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  lease public.leases%ROWTYPE;
  owner_id uuid;
  object record;
  prefix text;
  object_count integer := 0;
  signed_time timestamptz;
  renter_signer boolean;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'authenticated'
    OR auth.role() IS DISTINCT FROM 'authenticated' OR actor IS NULL
    OR (auth.jwt()->>'is_anonymous')='true' THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Authentication required';
  END IF;
  PERFORM 1 FROM auth.users u WHERE u.id=actor AND u.is_anonymous IS FALSE
    AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Authentication required';
  END IF;
  IF p_lease_id IS NULL OR p_version_id IS NULL OR p_accepted IS DISTINCT FROM true
    OR p_consent_version IS DISTINCT FROM 'lcr-demo-signature-v1'
    OR p_language IS NULL OR p_language NOT IN ('en','es') THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Invalid signing request';
  END IF;
  PERFORM 1 FROM lcr_private.lease_signing_settings WHERE singleton AND demo_enabled FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE='PT503', MESSAGE='Lease signing is disabled';
  END IF;
  SELECT l.* INTO lease FROM public.leases l WHERE l.id=p_lease_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Lease unavailable';
  END IF;
  SELECT p.landlord_id INTO owner_id FROM public.properties p WHERE p.id=lease.property_id FOR SHARE;
  renter_signer:=actor=lease.renter_id;
  IF NOT renter_signer AND actor IS DISTINCT FROM owner_id THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Only the renter and landlord may sign';
  END IF;
  IF lease.contract_snapshot IS NULL OR lease.contract_snapshot->>'landlord_id' IS DISTINCT FROM owner_id::text THEN
    RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Contract authority changed; reissue the lease';
  END IF;
  prefix:=p_lease_id::text||'/versions/'||p_version_id::text||'/';
  IF renter_signer AND lease.status IN ('signed','active') AND lease.signed_by=actor
    AND lease.signed_version_id=p_version_id AND lease.signature_consent_version=p_consent_version
    AND lease.signature_language=p_language AND lease.signed_at IS NOT NULL
    AND lease.signature_url=prefix||'signature.png' THEN
    RETURN jsonb_build_object('lease_id',lease.id,'version_id',p_version_id,'status',lease.status,'signed_at',lease.signed_at);
  ELSIF NOT renter_signer AND lease.status='active' AND lease.landlord_signed_by=actor
    AND lease.landlord_signed_version_id=p_version_id
    AND lease.landlord_signature_consent_version=p_consent_version
    AND lease.landlord_signature_language=p_language AND lease.landlord_signed_at IS NOT NULL
    AND lease.landlord_signature_url=prefix||'signature.png' THEN
    RETURN jsonb_build_object('lease_id',lease.id,'version_id',p_version_id,'status','active','signed_at',lease.landlord_signed_at);
  END IF;
  IF (renter_signer AND (lease.status IS DISTINCT FROM 'sent_for_signature'
      OR lease.signed_at IS NOT NULL OR lease.signed_by IS NOT NULL OR lease.signed_version_id IS NOT NULL
      OR lease.signature_url IS NOT NULL OR lease.document_url IS NOT NULL))
    OR (NOT renter_signer AND (lease.status IS DISTINCT FROM 'signed'
      OR lease.signed_at IS NULL OR lease.signed_by IS DISTINCT FROM lease.renter_id
      OR lease.signed_version_id IS NULL OR lease.landlord_signed_at IS NOT NULL
      OR lease.signature_language IS DISTINCT FROM p_language
      OR lease.signature_url IS DISTINCT FROM lease.id::text||'/versions/'||lease.signed_version_id::text||'/signature.png'
      OR lease.document_url IS DISTINCT FROM lease.id::text||'/versions/'||lease.signed_version_id::text||'/lease-signed.pdf')) THEN
    RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Lease cannot be signed';
  END IF;
  FOR object IN SELECT o.name,o.owner_id,o.metadata,o.archived_at,o.is_delete_marker FROM storage.objects o
    WHERE o.bucket_id='leases' AND o.name IN (prefix||'signature.png',prefix||'lease-signed.pdf')
    ORDER BY o.name FOR SHARE LOOP
    IF object.owner_id IS DISTINCT FROM actor::text OR object.archived_at IS NOT NULL
      OR object.is_delete_marker IS DISTINCT FROM false
      OR object.metadata->>'mimetype' IS DISTINCT FROM
        (CASE WHEN object.name=prefix||'signature.png' THEN 'image/png' ELSE 'application/pdf' END)
      OR jsonb_typeof(object.metadata->'size') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Signing documents unavailable';
    END IF;
    IF (object.metadata->>'size')::numeric < 1 OR (object.metadata->>'size')::numeric >
      (CASE WHEN object.name=prefix||'signature.png' THEN 1048576 ELSE 20971520 END) THEN
      RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Signing documents unavailable';
    END IF;
    object_count:=object_count+1;
  END LOOP;
  IF object_count<>2 THEN
    RAISE EXCEPTION USING ERRCODE='PT409', MESSAGE='Signing documents unavailable';
  END IF;
  signed_time:=clock_timestamp();
  IF renter_signer THEN
    UPDATE public.leases SET signature_url=prefix||'signature.png', document_url=prefix||'lease-signed.pdf',
      signed_by=actor,signed_version_id=p_version_id,signature_consent_version=p_consent_version,
      signature_language=p_language,signature_consented_at=signed_time,signed_at=signed_time,
      updated_at=signed_time,status='signed' WHERE id=p_lease_id;
  ELSE
    UPDATE public.leases SET landlord_signature_url=prefix||'signature.png',
      landlord_document_url=prefix||'lease-signed.pdf',document_url=prefix||'lease-signed.pdf',
      landlord_signed_by=actor,landlord_signed_version_id=p_version_id,
      landlord_signature_consent_version=p_consent_version,landlord_signature_language=p_language,
      landlord_signed_at=signed_time,updated_at=signed_time,status='active' WHERE id=p_lease_id;
    UPDATE public.properties SET status='paused',updated_at=signed_time WHERE id=lease.property_id;
    -- Preserve the existing 10% expected-commission rule as a record only.
    INSERT INTO public.commissions(lease_id,agent_id,amount_mxn,status)
      SELECT lease.id,p.agent_id,lease.monthly_rent*0.1,'pending'
      FROM public.properties p WHERE p.id=lease.property_id AND p.agent_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM public.commissions c WHERE c.lease_id=lease.id AND c.agent_id=p.agent_id);
  END IF;
  RETURN jsonb_build_object('lease_id',p_lease_id,'version_id',p_version_id,
    'status',CASE WHEN renter_signer THEN 'signed' ELSE 'active' END,'signed_at',signed_time);
END;
$$;
ALTER FUNCTION public.finalize_lease_signature(uuid,uuid,text,text,boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.finalize_lease_signature(uuid,uuid,text,text,boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.finalize_lease_signature(uuid,uuid,text,text,boolean) TO authenticated;
