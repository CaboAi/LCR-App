-- Caller supplies BEGIN and SET LOCAL lcr.test_project_ref. All changes roll back.
SAVEPOINT lease_finalization_checks;
CREATE FUNCTION pg_temp.expect_finalization_denied(input jsonb, expected_code text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    PERFORM public.finalize_lease_signature(
      (input->>'lease')::uuid, (input->>'version')::uuid,
      input->>'consent', input->>'language', (input->>'accepted')::boolean);
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = expected_code THEN RETURN; END IF;
    RAISE EXCEPTION 'Unexpected finalization denial: % / %', SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'Unauthorized finalization succeeded';
END;
$$;

DO $$
DECLARE
  owner_id uuid := '6b060000-0000-4000-8000-000000000001';
  agent_id uuid := '6b060000-0000-4000-8000-000000000002';
  renter_id uuid := '6b060000-0000-4000-8000-000000000003';
  outsider_id uuid := '6b060000-0000-4000-8000-000000000004';
  anonymous_id uuid := '6b060000-0000-4000-8000-000000000005';
  property_id uuid := '6b064000-0000-4000-8000-000000000001';
  lease_id uuid := '6b062000-0000-4000-8000-000000000001';
  version_id uuid := '6b065000-0000-4000-8000-000000000001';
  input jsonb;
  original jsonb;
  current_row jsonb;
  result jsonb;
  replay jsonb;
  actor record;
  mutation jsonb;
  state text;
  field_name text;
  path text;
  checks integer := 0;
BEGIN
  IF current_setting('lcr.test_project_ref',true) IS DISTINCT FROM 'kcabxjlytexswalqdvut' THEN
    RAISE EXCEPTION 'Isolated demo project setting required';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id::text LIKE '6b06%')
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id::text LIKE '6b06%')
    OR EXISTS (SELECT 1 FROM public.properties WHERE id=property_id)
    OR EXISTS (SELECT 1 FROM public.leases WHERE id=lease_id)
    OR EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='leases' AND name LIKE lease_id::text||'/%') THEN
    RAISE EXCEPTION 'Reserved synthetic finalization fixtures already exist';
  END IF;
  INSERT INTO auth.users(id,aud,role,is_anonymous)
    SELECT id,'authenticated','authenticated',id=anonymous_id
    FROM unnest(ARRAY[owner_id,agent_id,renter_id,outsider_id,anonymous_id]) AS id;
  INSERT INTO public.profiles(id,role) VALUES(owner_id,'landlord'),(agent_id,'agent'),
    (renter_id,'renter'),(outsider_id,'renter'),(anonymous_id,'renter');
  INSERT INTO public.properties(id,landlord_id,agent_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn)
    VALUES(property_id,owner_id,agent_id,'Synthetic finalization','Synthetic city','apartment',2,1,25000);
  INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,status,monthly_rent,deposit_amount)
    VALUES(lease_id,property_id,renter_id,'2026-10-01','2027-10-01','sent_for_signature',25000,25000);
  INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
    ('leases',lease_id::text||'/versions/'||version_id::text||'/signature.png',renter_id::text,'{"size":100,"mimetype":"image/png"}'),
    ('leases',lease_id::text||'/versions/'||version_id::text||'/lease-signed.pdf',renter_id::text,'{"size":100,"mimetype":"application/pdf"}');
  input:=jsonb_build_object('lease',lease_id,'version',version_id,'consent','lcr-demo-signature-v1','language','en','accepted',true);
  SELECT to_jsonb(l) INTO original FROM public.leases l WHERE id=lease_id;

  -- Installed client rights: neither table DML nor settings can bypass the operation.
  IF has_table_privilege('authenticated','lcr_private.lease_signing_settings','UPDATE')
    OR has_table_privilege('anon','lcr_private.lease_signing_settings','SELECT')
    OR has_function_privilege('anon','public.finalize_lease_signature(uuid,uuid,text,text,boolean)','EXECUTE')
    OR has_table_privilege('authenticated','public.leases','UPDATE') THEN
    RAISE EXCEPTION 'Finalization privilege boundary failed';
  END IF;
  checks:=checks+1;
  UPDATE lcr_private.lease_signing_settings SET demo_enabled=false;
  PERFORM set_config('request.jwt.claim.sub',renter_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',renter_id,'role','authenticated','is_anonymous',false)::text,true);
  FOREACH field_name IN ARRAY ARRAY['is_anonymous','banned_until','deleted_at'] LOOP
    EXECUTE format('UPDATE auth.users SET %I=%s WHERE id=%L',field_name,
      CASE WHEN field_name='is_anonymous' THEN 'true' ELSE 'clock_timestamp()+interval ''1 day''' END,renter_id);
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM pg_temp.expect_finalization_denied(input,'42501');
    EXECUTE 'RESET ROLE'; checks:=checks+1;
    UPDATE auth.users SET is_anonymous=false,banned_until=NULL,deleted_at=NULL WHERE id=renter_id;
  END LOOP;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.expect_finalization_denied(input,'PT503');
  EXECUTE 'RESET ROLE'; checks:=checks+1;
  UPDATE lcr_private.lease_signing_settings SET demo_enabled=true;

  FOR actor IN SELECT * FROM (VALUES
    ('anon',NULL::uuid,false),('authenticated',owner_id,false),('authenticated',agent_id,false),
    ('authenticated',outsider_id,false),('authenticated',anonymous_id,true),
    ('authenticated','6b060000-0000-4000-8000-000000000099'::uuid,false)
  ) a(db_role,subject,anonymous_user) LOOP
    PERFORM set_config('request.jwt.claim.sub',coalesce(actor.subject::text,''),true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor.subject,'role',actor.db_role,'is_anonymous',actor.anonymous_user)::text,true);
    EXECUTE format('SET LOCAL ROLE %I',actor.db_role);
    PERFORM pg_temp.expect_finalization_denied(input,'42501');
    EXECUTE 'RESET ROLE'; checks:=checks+1;
    SELECT to_jsonb(l) INTO current_row FROM public.leases l WHERE id=lease_id;
    IF current_row IS DISTINCT FROM original THEN RAISE EXCEPTION 'Denied actor changed lease'; END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub',renter_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',renter_id,'role','authenticated','is_anonymous',false)::text,true);
  FOR mutation IN SELECT value FROM jsonb_array_elements('[{"accepted":false},{"accepted":null},{"consent":null},{"consent":"unknown"},{"language":"fr"},{"language":null},{"lease":null},{"version":null}]') LOOP
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM pg_temp.expect_finalization_denied(input||mutation,'22023');
    EXECUTE 'RESET ROLE'; checks:=checks+1;
  END LOOP;
  FOREACH state IN ARRAY ARRAY['pending','signed','active','completed','cancelled'] LOOP
    UPDATE public.leases SET status=state WHERE id=lease_id;
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM pg_temp.expect_finalization_denied(input,'PT409');
    EXECUTE 'RESET ROLE'; checks:=checks+1;
  END LOOP;
  UPDATE public.leases SET status='sent_for_signature' WHERE id=lease_id;
  FOREACH field_name IN ARRAY ARRAY['signature_url','document_url','signed_at','signed_by','signed_version_id','signature_consent_version','signature_language','signature_consented_at'] LOOP
    EXECUTE format('UPDATE public.leases SET %I=%s WHERE id=%L',field_name,
      CASE WHEN field_name IN ('signed_at','signature_consented_at') THEN 'clock_timestamp()'
        WHEN field_name='signed_by' THEN quote_literal(renter_id)||'::uuid'
        WHEN field_name='signed_version_id' THEN quote_literal(version_id)||'::uuid'
        ELSE quote_literal('stale') END,lease_id);
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM pg_temp.expect_finalization_denied(input,'PT409');
    EXECUTE 'RESET ROLE'; checks:=checks+1;
    EXECUTE format('UPDATE public.leases SET %I=NULL WHERE id=%L',field_name,lease_id);
  END LOOP;
  FOREACH path IN ARRAY ARRAY['signature.png','lease-signed.pdf'] LOOP
    UPDATE storage.objects SET name=name||'.held' WHERE bucket_id='leases' AND name=lease_id::text||'/versions/'||version_id::text||'/'||path;
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM pg_temp.expect_finalization_denied(input,'PT409');
    EXECUTE 'RESET ROLE'; checks:=checks+1;
    UPDATE storage.objects SET name=lease_id::text||'/versions/'||version_id::text||'/'||path
      WHERE bucket_id='leases' AND name=lease_id::text||'/versions/'||version_id::text||'/'||path||'.held';
    FOR mutation IN SELECT value FROM jsonb_array_elements('[{"owner":"wrong"},{"size":0},{"size":-1},{"size":30000000},{"size":null},{"size":"nonsense"},{"mimetype":"text/html"},{"mimetype":null},{"archived":true},{"deleted":true}]') LOOP
      UPDATE storage.objects SET
        owner_id=CASE WHEN mutation ? 'owner' THEN outsider_id::text ELSE renter_id::text END,
        metadata=jsonb_build_object('size',100,'mimetype',CASE WHEN path='signature.png' THEN 'image/png' ELSE 'application/pdf' END)
          ||(mutation-'owner'-'archived'-'deleted'),
        archived_at=CASE WHEN mutation ? 'archived' THEN now() ELSE NULL END,
        is_delete_marker=mutation ? 'deleted'
        WHERE bucket_id='leases' AND name=lease_id::text||'/versions/'||version_id::text||'/'||path;
      EXECUTE 'SET LOCAL ROLE authenticated';
      PERFORM pg_temp.expect_finalization_denied(input,'PT409');
      EXECUTE 'RESET ROLE'; checks:=checks+1;
    END LOOP;
    UPDATE storage.objects SET owner_id=renter_id::text,archived_at=NULL,is_delete_marker=false,
      metadata=jsonb_build_object('size',100,'mimetype',CASE WHEN path='signature.png' THEN 'image/png' ELSE 'application/pdf' END)
      WHERE bucket_id='leases' AND name=lease_id::text||'/versions/'||version_id::text||'/'||path;
  END LOOP;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM pg_temp.expect_finalization_denied(input||'{"version":"6b065000-0000-4000-8000-000000000099"}','PT409');
  EXECUTE 'RESET ROLE'; checks:=checks+1;
  SELECT to_jsonb(l) INTO current_row FROM public.leases l WHERE id=lease_id;
  IF current_row IS DISTINCT FROM original THEN RAISE EXCEPTION 'Rejected inputs changed lease'; END IF;
  checks:=checks+1;

  EXECUTE 'SET LOCAL ROLE authenticated';
  result:=public.finalize_lease_signature(lease_id,version_id,'lcr-demo-signature-v1','en',true);
  replay:=public.finalize_lease_signature(lease_id,version_id,'lcr-demo-signature-v1','en',true);
  PERFORM pg_temp.expect_finalization_denied(input||'{"version":"6b065000-0000-4000-8000-000000000002"}','PT409');
  PERFORM pg_temp.expect_finalization_denied(input||'{"language":"es"}','PT409');
  EXECUTE 'RESET ROLE';
  checks:=checks+4;
  SELECT to_jsonb(l) INTO current_row FROM public.leases l WHERE id=lease_id;
  IF result IS DISTINCT FROM replay OR result->>'status'<>'signed'
    OR result->>'lease_id'<>lease_id::text OR result->>'version_id'<>version_id::text
    OR current_row->>'signed_by'<>renter_id::text
    OR current_row->>'signature_language'<>'en'
    OR current_row->>'signature_consent_version'<>'lcr-demo-signature-v1'
    OR current_row->>'signed_at' IS NULL
    OR current_row->>'signed_at' IS DISTINCT FROM current_row->>'signature_consented_at'
    OR current_row->>'signed_version_id'<>version_id::text
    OR current_row->>'signature_url'<>lease_id::text||'/versions/'||version_id::text||'/signature.png'
    OR current_row->>'document_url'<>lease_id::text||'/versions/'||version_id::text||'/lease-signed.pdf'
    OR (current_row-ARRAY['status','updated_at','signed_at','signature_url','document_url','signed_by','signed_version_id','signature_consent_version','signature_language','signature_consented_at'])
      IS DISTINCT FROM (original-ARRAY['status','updated_at','signed_at','signature_url','document_url','signed_by','signed_version_id','signature_consent_version','signature_language','signature_consented_at'])
    OR EXISTS(SELECT 1 FROM public.payments p WHERE p.lease_id=(result->>'lease_id')::uuid) THEN
    RAISE EXCEPTION 'Finalization result, consent, immutable terms or replay failed';
  END IF;
  checks:=checks+1;
  RAISE NOTICE 'PASS_F06B: % assertions',checks;
END;
$$;
ROLLBACK TO SAVEPOINT lease_finalization_checks;
