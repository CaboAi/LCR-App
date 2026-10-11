-- Metadata-only regressions. The caller must verify the connection independently.
-- An outer rollback transaction is required; no Storage bytes are created here.
SAVEPOINT f04b_lease_upload_tests;
DO $$ BEGIN
  IF current_setting('lcr.test_project_ref', true) IS DISTINCT FROM 'kcabxjlytexswalqdvut' THEN
    RAISE EXCEPTION 'Lease upload tests require the explicit isolated demo project';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (
    '15000000-0000-4000-8000-000000000001',
    '15000000-0000-4000-8000-000000000002',
    '15000000-0000-4000-8000-000000000003',
    '15000000-0000-4000-8000-000000000004'
  )) OR EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'f04b-other') THEN
    RAISE EXCEPTION 'Reserved upload fixtures already exist; never substitute customer records';
  END IF;
END $$;

-- Metadata-only fixtures: bypass Storage's direct-SQL delete trigger so the
-- tests exercise RLS DELETE guards. Real object bytes must use Storage.remove.
SET LOCAL storage.allow_delete_query = 'true';

INSERT INTO auth.users (id, aud, role)
SELECT ('15000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated'
FROM generate_series(1, 4) n;
INSERT INTO public.profiles (id)
SELECT ('15000000-0000-4000-8000-00000000000' || n)::uuid FROM generate_series(1, 4) n;
INSERT INTO public.properties (
  id, landlord_id, agent_id, address, city, property_type, bedrooms, bathrooms, monthly_rent_mxn
) VALUES (
  '45000000-0000-4000-8000-000000000001',
  '15000000-0000-4000-8000-000000000001',
  '15000000-0000-4000-8000-000000000002',
  'Synthetic upload fixture', 'Synthetic', 'apartment', 1, 1, 12000
);
INSERT INTO public.leases (id, property_id, renter_id, start_date, end_date, status) VALUES
  ('25000000-0000-4000-8000-000000000001', '45000000-0000-4000-8000-000000000001', '15000000-0000-4000-8000-000000000003', '2026-10-01', '2026-11-01', 'sent_for_signature'),
  ('25000000-0000-4000-8000-000000000002', '45000000-0000-4000-8000-000000000001', '15000000-0000-4000-8000-000000000004', '2026-10-01', '2026-11-01', 'sent_for_signature');
INSERT INTO storage.buckets (id, name, public) VALUES ('f04b-other', 'f04b-other', false);
INSERT INTO storage.objects (bucket_id, name, metadata) VALUES
  ('leases', '25000000-0000-4000-8000-000000000001/versions/55000000-0000-4000-8000-000000000001/signature.png', '{"fixture":"original signature"}'),
  ('leases', '25000000-0000-4000-8000-000000000001/versions/55000000-0000-4000-8000-000000000001/lease-signed.pdf', '{"fixture":"original document"}'),
  ('leases', '25000000-0000-4000-8000-000000000001/signature.png', '{"fixture":"legacy signature"}'),
  ('leases', '25000000-0000-4000-8000-000000000001/lease-signed.pdf', '{"fixture":"legacy document"}'),
  ('f04b-other', 'probe.txt', '{"fixture":"other bucket"}');

-- These broad grants/policies must not defeat the new restrictive lease guards.
-- The final savepoint rollback removes them and every synthetic row.
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;
CREATE POLICY "F04b rollback broad all" ON storage.objects FOR ALL TO PUBLIC
  USING (true) WITH CHECK (true);

DO $$
DECLARE
  actor RECORD;
  filename TEXT;
  statement TEXT;
  inserted_rows INTEGER;
  affected_rows INTEGER;
  original_objects JSONB;
  current_objects JSONB;
  original_object_id UUID;
  own_lease TEXT := '25000000-0000-4000-8000-000000000001';
  original_path TEXT := '25000000-0000-4000-8000-000000000001/versions/55000000-0000-4000-8000-000000000001/lease-signed.pdf';
BEGIN
  SELECT id INTO STRICT original_object_id FROM storage.objects
  WHERE bucket_id = 'leases' AND name = original_path;
  FOR actor IN SELECT * FROM (VALUES
    ('owner', 'authenticated', '15000000-0000-4000-8000-000000000001', false, false, '55000000-0000-4000-8000-000000000011'),
    ('assigned agent', 'authenticated', '15000000-0000-4000-8000-000000000002', false, false, '55000000-0000-4000-8000-000000000012'),
    ('renter', 'authenticated', '15000000-0000-4000-8000-000000000003', false, true, '55000000-0000-4000-8000-000000000013'),
    ('outsider', 'authenticated', '15000000-0000-4000-8000-000000000004', false, false, '55000000-0000-4000-8000-000000000014'),
    ('anonymous role', 'anon', NULL::TEXT, false, false, '55000000-0000-4000-8000-000000000015'),
    ('anonymous Auth user', 'authenticated', '15000000-0000-4000-8000-000000000003', true, false, '55000000-0000-4000-8000-000000000016')
  ) AS actors(label, db_role, subject, anonymous_user, allowed_upload, version_id) LOOP
    FOREACH filename IN ARRAY ARRAY['signature.png', 'lease-signed.pdf'] LOOP
      EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
      PERFORM set_config('request.jwt.claim.sub', coalesce(actor.subject, ''), true);
      PERFORM set_config('request.jwt.claims', jsonb_build_object('role', actor.db_role, 'sub', actor.subject, 'is_anonymous', actor.anonymous_user)::TEXT, true);
      PERFORM set_config('storage.operation', 'storage.object.upload', true);
      inserted_rows := 0;
      BEGIN
        INSERT INTO storage.objects (bucket_id, name, metadata)
        VALUES ('leases', own_lease || '/versions/' || actor.version_id || '/' || filename, '{"fixture":"new version"}');
        GET DIAGNOSTICS inserted_rows = ROW_COUNT;
      EXCEPTION WHEN insufficient_privilege THEN
        IF actor.allowed_upload THEN
          RAISE EXCEPTION 'Eligible renter upload was denied for %', filename;
        END IF;
      END;
      EXECUTE 'RESET ROLE';
      IF inserted_rows <> (CASE WHEN actor.allowed_upload THEN 1 ELSE 0 END) THEN
        RAISE EXCEPTION '% upload authorization failed for %', actor.label, filename;
      END IF;
      IF (SELECT count(*) FROM storage.objects WHERE bucket_id = 'leases' AND name = own_lease || '/versions/' || actor.version_id || '/' || filename)
         <> (CASE WHEN actor.allowed_upload THEN 1 ELSE 0 END) THEN
        RAISE EXCEPTION '% upload changed unexpected fixture state', actor.label;
      END IF;
    END LOOP;

    SELECT jsonb_agg(to_jsonb(o) ORDER BY o.id) INTO original_objects
    FROM storage.objects o WHERE (o.bucket_id = 'leases' AND o.name LIKE own_lease || '/%') OR o.bucket_id = 'f04b-other';
    FOREACH statement IN ARRAY ARRAY[
      format('UPDATE storage.objects SET metadata = %L::jsonb WHERE bucket_id = %L AND name = %L', '{"fixture":"forged replacement"}', 'leases', original_path),
      format('UPDATE storage.objects SET name = %L WHERE bucket_id = %L AND name = %L', own_lease || '/versions/55000000-0000-4000-8000-000000000099/lease-signed.pdf', 'leases', original_path),
      format('UPDATE storage.objects SET bucket_id = %L WHERE bucket_id = %L AND name = %L', 'f04b-other', 'leases', original_path),
      format('UPDATE storage.objects SET bucket_id = %L, name = %L WHERE bucket_id = %L AND name = %L', 'leases', own_lease || '/versions/55000000-0000-4000-8000-000000000098/lease-signed.pdf', 'f04b-other', 'probe.txt'),
      format('DELETE FROM storage.objects WHERE bucket_id = %L AND name = %L', 'leases', original_path),
      format('INSERT INTO storage.objects (id, bucket_id, name, metadata) VALUES (%L::uuid, %L, %L, %L::jsonb) ON CONFLICT (id) DO UPDATE SET metadata = excluded.metadata', original_object_id, 'leases', original_path, '{"fixture":"forged upsert"}')
    ] LOOP
      EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
      PERFORM set_config('request.jwt.claim.sub', coalesce(actor.subject, ''), true);
      PERFORM set_config('request.jwt.claims', jsonb_build_object('role', actor.db_role, 'sub', actor.subject, 'is_anonymous', actor.anonymous_user)::TEXT, true);
      PERFORM set_config('storage.operation', 'storage.object.upload', true);
      affected_rows := 0;
      BEGIN
        EXECUTE statement;
        GET DIAGNOSTICS affected_rows = ROW_COUNT;
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
      EXECUTE 'RESET ROLE';
      IF affected_rows <> 0 THEN RAISE EXCEPTION '% changed an immutable lease object', actor.label; END IF;
      SELECT jsonb_agg(to_jsonb(o) ORDER BY o.id) INTO current_objects
      FROM storage.objects o WHERE (o.bucket_id = 'leases' AND o.name LIKE own_lease || '/%') OR o.bucket_id = 'f04b-other';
      IF current_objects IS DISTINCT FROM original_objects THEN
        RAISE EXCEPTION '% update/move/delete/upsert changed fixture rows', actor.label;
      END IF;
    END LOOP;
    RAISE NOTICE 'PASS: % upload authority and immutable object guards', actor.label;
  END LOOP;
END $$;

DO $$
DECLARE
  forbidden_path TEXT;
  lease_status TEXT;
  operation TEXT;
  own_lease TEXT := '25000000-0000-4000-8000-000000000001';
  fresh_path TEXT := '25000000-0000-4000-8000-000000000001/versions/55000000-0000-4000-8000-000000000020/lease-signed.pdf';
BEGIN
  FOREACH forbidden_path IN ARRAY ARRAY[
    own_lease || '/signature.png',
    own_lease || '/lease-signed.pdf',
    '25000000-0000-4000-8000-000000000002/versions/55000000-0000-4000-8000-000000000020/signature.png',
    '25000000-0000-4000-8000-000000000099/versions/55000000-0000-4000-8000-000000000020/signature.png',
    own_lease || '/versions/not-a-uuid/signature.png',
    own_lease || '/versions/55000000-0000-4000-8000-ABCDEFABCDEF/signature.png',
    own_lease || '/versions/55000000-0000-4000-8000-000000000020/other.pdf',
    own_lease || '/versions/55000000-0000-4000-8000-000000000020/signature.svg',
    own_lease || '/versions/55000000-0000-4000-8000-000000000020/nested/lease-signed.pdf',
    '/' || fresh_path,
    fresh_path || '/',
    fresh_path || '?token=synthetic',
    replace(fresh_path, '/versions/', '%2Fversions%2F'),
    own_lease || '/versions/../55000000-0000-4000-8000-000000000020/signature.png'
  ] LOOP
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claim.sub', '15000000-0000-4000-8000-000000000003', true);
    PERFORM set_config('request.jwt.claims', '{"role":"authenticated","sub":"15000000-0000-4000-8000-000000000003","is_anonymous":false}', true);
    PERFORM set_config('storage.operation', 'storage.object.upload', true);
    BEGIN
      INSERT INTO storage.objects (bucket_id, name) VALUES ('leases', forbidden_path);
      RAISE EXCEPTION 'Renter inserted forbidden lease path %', forbidden_path;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    EXECUTE 'RESET ROLE';
  END LOOP;
  RAISE NOTICE 'PASS: legacy, malformed and cross-lease uploads denied';

  PERFORM set_config('request.jwt.claim.sub', '15000000-0000-4000-8000-000000000003', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","sub":"15000000-0000-4000-8000-000000000003","is_anonymous":false}', true);
  FOREACH lease_status IN ARRAY ARRAY['pending', 'active', 'signed', 'completed', 'cancelled', 'canceled', 'rejected', 'unknown'] LOOP
    UPDATE public.leases SET status = lease_status WHERE id = own_lease::uuid;
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('storage.operation', 'storage.object.upload', true);
    BEGIN
      INSERT INTO storage.objects (bucket_id, name) VALUES ('leases', fresh_path);
      RAISE EXCEPTION 'Renter uploaded while lease status was %', lease_status;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    EXECUTE 'RESET ROLE';
  END LOOP;
  UPDATE public.leases SET status = 'sent_for_signature' WHERE id = own_lease::uuid;
  RAISE NOTICE 'PASS: only sent_for_signature permits renter uploads';

  FOREACH operation IN ARRAY ARRAY['storage.object.sign_upload_url', 'storage.object.upload_signed', 'storage.object.copy', 'storage.tus.upload.create', 'storage.s3.upload', 'storage.unexpected'] LOOP
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('storage.operation', operation, true);
    BEGIN
      INSERT INTO storage.objects (bucket_id, name) VALUES ('leases', fresh_path);
      RAISE EXCEPTION 'Lease insertion accepted unsupported Storage operation %', operation;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    EXECUTE 'RESET ROLE';
  END LOOP;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('storage.operation', '', true);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name) VALUES ('leases', fresh_path);
    RAISE EXCEPTION 'Lease insertion accepted an absent Storage operation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS: signed-upload capabilities and alternate operations denied';

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('storage.operation', 'storage.object.upload', true);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, metadata)
    VALUES ('leases', own_lease || '/versions/55000000-0000-4000-8000-000000000001/lease-signed.pdf', '{"fixture":"duplicate replacement"}');
    RAISE EXCEPTION 'Repeated version insertion unexpectedly succeeded';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
  IF (SELECT metadata FROM storage.objects WHERE bucket_id = 'leases' AND name = own_lease || '/versions/55000000-0000-4000-8000-000000000001/lease-signed.pdf')
     IS DISTINCT FROM '{"fixture":"original document"}'::jsonb THEN
    RAISE EXCEPTION 'Duplicate insertion changed original metadata';
  END IF;
  RAISE NOTICE 'PASS: duplicate version insertion cannot replace original metadata';
END $$;

DO $$
DECLARE
  actor RECORD;
  actor_index INTEGER;
  actual_rows INTEGER;
BEGIN
  FOR actor IN SELECT * FROM (VALUES
    ('owner', '15000000-0000-4000-8000-000000000001'),
    ('assigned agent', '15000000-0000-4000-8000-000000000002'),
    ('renter', '15000000-0000-4000-8000-000000000003')
  ) AS actors(label, subject) LOOP
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claim.sub', actor.subject, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', actor.subject, 'is_anonymous', false)::TEXT, true);
    SELECT count(*) INTO actual_rows FROM storage.objects
    WHERE bucket_id = 'leases' AND name LIKE '25000000-0000-4000-8000-000000000001/%';
    IF actual_rows <> 6 THEN RAISE EXCEPTION '% cannot read all legacy/versioned fixture objects', actor.label; END IF;
    EXECUTE 'RESET ROLE';
  END LOOP;

  FOREACH actor_index IN ARRAY ARRAY[1, 2, 3] LOOP
    IF actor_index = 1 THEN
      EXECUTE 'SET LOCAL ROLE anon';
      PERFORM set_config('request.jwt.claim.sub', '', true);
      PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
    ELSIF actor_index = 2 THEN
      EXECUTE 'SET LOCAL ROLE authenticated';
      PERFORM set_config('request.jwt.claim.sub', '15000000-0000-4000-8000-000000000004', true);
      PERFORM set_config('request.jwt.claims', '{"role":"authenticated","sub":"15000000-0000-4000-8000-000000000004","is_anonymous":false}', true);
    ELSE
      EXECUTE 'SET LOCAL ROLE authenticated';
      PERFORM set_config('request.jwt.claim.sub', '15000000-0000-4000-8000-000000000003', true);
      PERFORM set_config('request.jwt.claims', '{"role":"authenticated","sub":"15000000-0000-4000-8000-000000000003","is_anonymous":true}', true);
    END IF;
    IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'leases' AND name LIKE '25000000-0000-4000-8000-000000000001/%') THEN
      RAISE EXCEPTION 'Anonymous/outsider read access expanded';
    END IF;
    INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('f04b-other', 'allowed.txt', '{"fixture":"other insert"}');
    UPDATE storage.objects SET metadata = '{"fixture":"other update"}' WHERE bucket_id = 'f04b-other' AND name = 'allowed.txt';
    GET DIAGNOSTICS actual_rows = ROW_COUNT;
    IF actual_rows <> 1 THEN RAISE EXCEPTION 'Other-bucket update was restricted'; END IF;
    DELETE FROM storage.objects WHERE bucket_id = 'f04b-other' AND name = 'allowed.txt';
    GET DIAGNOSTICS actual_rows = ROW_COUNT;
    IF actual_rows <> 1 THEN RAISE EXCEPTION 'Other-bucket deletion was restricted'; END IF;
    EXECUTE 'RESET ROLE';
  END LOOP;
  RAISE NOTICE 'PASS: participant legacy/version reads retained and other-bucket writes unchanged';

  EXECUTE 'SET LOCAL ROLE service_role';
  INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('leases', 'trusted-server-fixture.txt', '{"fixture":"server insert"}');
  UPDATE storage.objects SET metadata = '{"fixture":"server update"}' WHERE bucket_id = 'leases' AND name = 'trusted-server-fixture.txt';
  GET DIAGNOSTICS actual_rows = ROW_COUNT;
  IF actual_rows <> 1 THEN RAISE EXCEPTION 'Trusted server update was restricted'; END IF;
  DELETE FROM storage.objects WHERE bucket_id = 'leases' AND name = 'trusted-server-fixture.txt';
  GET DIAGNOSTICS actual_rows = ROW_COUNT;
  IF actual_rows <> 1 THEN RAISE EXCEPTION 'Trusted server deletion was restricted'; END IF;
  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS: trusted server Storage operations retained';
END $$;

ROLLBACK TO SAVEPOINT f04b_lease_upload_tests;
RELEASE SAVEPOINT f04b_lease_upload_tests;
