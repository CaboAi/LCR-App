-- Metadata-only Step 7 checks. Independently verify the connection and wrap in
-- BEGIN / SET LOCAL lcr.test_project_ref / ROLLBACK. Never create real bytes here.
SAVEPOINT f07_property_photos;
DO $$ BEGIN
  IF current_setting('lcr.test_project_ref', true) IS DISTINCT FROM 'kcabxjlytexswalqdvut' THEN
    RAISE EXCEPTION 'Property-photo tests require the explicit isolated demo';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id::text LIKE '17000000-0000-4000-8000-%')
     OR EXISTS (SELECT 1 FROM public.properties WHERE id::text LIKE '47000000-0000-4000-8000-%')
     OR EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'property-photos' AND name LIKE '17000000-%')
     OR EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'f07-other') THEN
    RAISE EXCEPTION 'Reserved Step 7 fixtures already exist';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'property-photos' AND public) THEN
    RAISE EXCEPTION 'Public property-photo bucket must already be installed';
  END IF;
END $$;
SET LOCAL storage.allow_delete_query = 'true';
INSERT INTO auth.users (id, aud, role, is_anonymous)
SELECT ('17000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated', n = 6
FROM generate_series(1, 6) n;
INSERT INTO public.profiles (id, role)
SELECT ('17000000-0000-4000-8000-00000000000' || n)::uuid,
  (CASE WHEN n IN (1, 4) THEN 'landlord' WHEN n IN (2, 5) THEN 'agent' ELSE 'renter' END)::public.user_role
FROM generate_series(1, 6) n;
INSERT INTO public.properties (id, landlord_id, agent_id, address, city, property_type, bedrooms, bathrooms, monthly_rent_mxn) VALUES
('47000000-0000-4000-8000-000000000001', '17000000-0000-4000-8000-000000000001', '17000000-0000-4000-8000-000000000002', 'Synthetic photo A', 'Synthetic', 'apartment', 1, 1, 12000),
('47000000-0000-4000-8000-000000000002', '17000000-0000-4000-8000-000000000004', '17000000-0000-4000-8000-000000000005', 'Synthetic photo B', 'Synthetic', 'apartment', 1, 1, 12000),
('47000000-0000-4000-8000-000000000003', '17000000-0000-4000-8000-000000000001', '17000000-0000-4000-8000-000000000005', 'Synthetic photo C', 'Synthetic', 'apartment', 1, 1, 12000);
INSERT INTO public.leases (id, property_id, renter_id, start_date, end_date, status) VALUES
('27000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000001', '17000000-0000-4000-8000-000000000003', '2026-10-01', '2026-11-01', 'sent_for_signature');
INSERT INTO storage.buckets (id, name, public) VALUES ('f07-other', 'f07-other', false);
INSERT INTO storage.objects (id, bucket_id, name, owner_id, metadata) VALUES
('57000000-0000-4000-8000-000000000001', 'property-photos', '17000000-0000-4000-8000-000000000001/47000000-0000-4000-8000-000000000001/original.jpg', '17000000-0000-4000-8000-000000000004', '{"fixture":"original"}'),
('57000000-0000-4000-8000-000000000002', 'property-photos', '17000000-0000-4000-8000-000000000004/47000000-0000-4000-8000-000000000002/original.jpg', '17000000-0000-4000-8000-000000000001', '{"fixture":"other property"}'),
('57000000-0000-4000-8000-000000000003', 'property-photos', '17000000-0000-4000-8000-000000000004/47000000-0000-4000-8000-000000000001/forged.jpg', '17000000-0000-4000-8000-000000000004', '{"fixture":"forged folder"}'),
('57000000-0000-4000-8000-000000000004', 'f07-other', 'original.jpg', null, '{"fixture":"other bucket"}'),
('57000000-0000-4000-8000-000000000005', 'leases', '27000000-0000-4000-8000-000000000001/versions/57000000-0000-4000-8000-000000000005/signature.png', null, '{"fixture":"lease"}');

-- Deliberately broad permissive access must never defeat the permanent guards.
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;
CREATE POLICY "F07 rollback broad all" ON storage.objects FOR ALL TO PUBLIC USING (true) WITH CHECK (true);

CREATE FUNCTION pg_temp.f07_probe(db_role text, subject text, anonymous_user boolean,
  operation text, statement text, expected_rows integer, label text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE affected integer := 0; before_rows jsonb; after_rows jsonb;
BEGIN
  SELECT jsonb_agg(to_jsonb(o) ORDER BY id) INTO before_rows FROM storage.objects o;
  EXECUTE format('SET LOCAL ROLE %I', db_role);
  PERFORM set_config('request.jwt.claim.sub', coalesce(subject, ''), true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('role', db_role, 'sub', subject, 'is_anonymous', anonymous_user)::text, true);
  PERFORM set_config('storage.operation', operation, true);
  BEGIN
    EXECUTE statement;
    GET DIAGNOSTICS affected = ROW_COUNT;
    -- Roll back successful probes as well as denials, retaining the observed count.
    RAISE SQLSTATE 'P0700';
  EXCEPTION WHEN SQLSTATE 'P0700' THEN NULL;
    WHEN insufficient_privilege THEN affected := 0;
  END;
  EXECUTE 'RESET ROLE';
  IF affected <> expected_rows THEN
    RAISE EXCEPTION 'FAIL %: expected % affected rows, got %', label, expected_rows, affected;
  END IF;
  SELECT jsonb_agg(to_jsonb(o) ORDER BY id) INTO after_rows FROM storage.objects o;
  IF after_rows IS DISTINCT FROM before_rows THEN RAISE EXCEPTION 'Probe leaked changes: %', label; END IF;
END $$;

DO $$
DECLARE actor record; stmt record; destination text; operation text; checks integer := 0;
  a text := '17000000-0000-4000-8000-000000000001/47000000-0000-4000-8000-000000000001/';
  b text := '17000000-0000-4000-8000-000000000004/47000000-0000-4000-8000-000000000002/';
  c text := '17000000-0000-4000-8000-000000000001/47000000-0000-4000-8000-000000000003/';
BEGIN
  FOR actor IN SELECT * FROM (VALUES
    ('owner', 'authenticated', '17000000-0000-4000-8000-000000000001', false, 1),
    ('assigned agent', 'authenticated', '17000000-0000-4000-8000-000000000002', false, 1),
    ('renter', 'authenticated', '17000000-0000-4000-8000-000000000003', false, 0),
    ('outsider/object uploader', 'authenticated', '17000000-0000-4000-8000-000000000004', false, 0),
    ('unassigned agent', 'authenticated', '17000000-0000-4000-8000-000000000005', false, 0),
    ('anonymous role', 'anon', null::text, false, 0),
    ('anonymous Auth', 'authenticated', '17000000-0000-4000-8000-000000000006', true, 0),
    ('owner with anonymous claim', 'authenticated', '17000000-0000-4000-8000-000000000001', true, 0)
  ) x(label, db_role, subject, anonymous_user, allowed) LOOP
    FOR stmt IN SELECT * FROM (VALUES
      ('upload', 'storage.object.upload', format('INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES(%L,%L,%L)', 'property-photos', a || 'new.jpg', actor.subject)),
      ('update authorization insert probe', 'storage.object.upload_update', format('INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES(%L,%L,%L)', 'property-photos', a || 'update-probe.jpg', actor.subject)),
      ('update', 'storage.object.upload_update', format('UPDATE storage.objects SET metadata=%L::jsonb WHERE id=%L::uuid', '{"fixture":"replacement"}', '57000000-0000-4000-8000-000000000001')),
      ('upsert', 'storage.object.upload', format('INSERT INTO storage.objects(id,bucket_id,name) VALUES(%L::uuid,%L,%L) ON CONFLICT(id) DO UPDATE SET metadata=%L::jsonb', '57000000-0000-4000-8000-000000000001', 'property-photos', a || 'original.jpg', '{"fixture":"upsert"}')),
      ('update authorization conflict probe', 'storage.object.upload_update', format('INSERT INTO storage.objects(id,bucket_id,name) VALUES(%L::uuid,%L,%L) ON CONFLICT(id) DO UPDATE SET metadata=%L::jsonb', '57000000-0000-4000-8000-000000000001', 'property-photos', a || 'original.jpg', '{"fixture":"update authorization"}')),
      ('rename', 'storage.object.move', format('UPDATE storage.objects SET name=%L WHERE id=%L::uuid', a || 'renamed.jpg', '57000000-0000-4000-8000-000000000001')),
      ('copy from public unrelated property', 'storage.object.copy', format('INSERT INTO storage.objects(bucket_id,name,metadata) SELECT %L,%L,metadata FROM storage.objects WHERE id=%L::uuid', 'property-photos', a || 'copy.jpg', '57000000-0000-4000-8000-000000000002')),
      ('versioned move insertion', 'storage.object.move', format('INSERT INTO storage.objects(bucket_id,name,metadata) SELECT %L,%L,metadata FROM storage.objects WHERE id=%L::uuid', 'property-photos', a || 'move-insert.jpg', '57000000-0000-4000-8000-000000000001')),
      ('copy overwrite update', 'storage.object.copy', format('UPDATE storage.objects SET metadata=%L::jsonb WHERE id=%L::uuid', '{"fixture":"copy overwrite"}', '57000000-0000-4000-8000-000000000001')),
      ('delete', 'storage.object.delete', format('DELETE FROM storage.objects WHERE id=%L::uuid', '57000000-0000-4000-8000-000000000001')),
      ('bulk delete', 'storage.object.delete_many', format('DELETE FROM storage.objects WHERE id=%L::uuid', '57000000-0000-4000-8000-000000000001')),
      ('versioned move deletion', 'storage.object.move', format('DELETE FROM storage.objects WHERE id=%L::uuid', '57000000-0000-4000-8000-000000000001'))
    ) s(label, operation, statement) LOOP
      PERFORM pg_temp.f07_probe(actor.db_role, actor.subject, actor.anonymous_user, stmt.operation, stmt.statement, actor.allowed, actor.label || ' ' || stmt.label);
      checks := checks + 1;
    END LOOP;
    PERFORM pg_temp.f07_probe(actor.db_role, actor.subject, actor.anonymous_user, 'storage.object.get', format('SELECT * FROM storage.objects WHERE bucket_id=%L AND name=%L', 'property-photos', a || 'original.jpg'), 1, actor.label || ' public metadata read');
    checks := checks + 1;
  END LOOP;

  FOREACH destination IN ARRAY ARRAY[
    b || 'moved.jpg',
    '17000000-0000-4000-8000-000000000001/47000000-0000-4000-8000-000000000099/missing.jpg',
    '17000000-0000-4000-8000-000000000004/47000000-0000-4000-8000-000000000001/forged-new.jpg',
    '17000000-0000-4000-8000-000000000001/not-a-uuid/bad.jpg', a || 'nested/bad.jpg',
    a || '../bad.jpg', '/' || a || 'bad.jpg', a || '', a || 'bad.jpg/', a || 'bad.jpg?token=x',
    replace(a, '/', '%2F') || 'bad.jpg'
  ] LOOP
    PERFORM pg_temp.f07_probe('authenticated', '17000000-0000-4000-8000-000000000001', false, 'storage.object.upload', format('INSERT INTO storage.objects(bucket_id,name,owner,owner_id) VALUES(%L,%L,%L::uuid,%L)', 'property-photos', destination, '17000000-0000-4000-8000-000000000001', '17000000-0000-4000-8000-000000000001'), 0, 'owner forged/malformed destination insert');
    PERFORM pg_temp.f07_probe('authenticated', '17000000-0000-4000-8000-000000000001', false, 'storage.object.move', format('UPDATE storage.objects SET name=%L WHERE id=%L::uuid', destination, '57000000-0000-4000-8000-000000000001'), 0, 'owner forbidden destination move');
    checks := checks + 2;
  END LOOP;
  FOR stmt IN SELECT * FROM (VALUES
    ('owner move between owned properties', '17000000-0000-4000-8000-000000000001', '57000000-0000-4000-8000-000000000001', c || 'moved.jpg', 1),
    ('agent cannot move to unassigned property', '17000000-0000-4000-8000-000000000002', '57000000-0000-4000-8000-000000000001', c || 'moved.jpg', 0),
    ('destination owner cannot move unauthorized source', '17000000-0000-4000-8000-000000000001', '57000000-0000-4000-8000-000000000002', a || 'moved.jpg', 0),
    ('forged own folder cannot authorize old row', '17000000-0000-4000-8000-000000000004', '57000000-0000-4000-8000-000000000003', b || 'moved.jpg', 0)
  ) x(label, subject, id, destination, allowed) LOOP
    PERFORM pg_temp.f07_probe('authenticated', stmt.subject, false, 'storage.object.move', format('UPDATE storage.objects SET name=%L WHERE id=%L::uuid', stmt.destination, stmt.id), stmt.allowed, stmt.label);
    checks := checks + 1;
  END LOOP;
  FOREACH operation IN ARRAY ARRAY['storage.object.sign_upload_url', 'storage.object.upload_signed', 'storage.tus.upload.create', 'storage.s3.upload', 'storage.unexpected', ''] LOOP
    PERFORM pg_temp.f07_probe('authenticated', '17000000-0000-4000-8000-000000000001', false, operation, format('INSERT INTO storage.objects(bucket_id,name) VALUES(%L,%L)', 'property-photos', a || 'capability.jpg'), 0, 'unsupported upload operation');
    PERFORM pg_temp.f07_probe('authenticated', '17000000-0000-4000-8000-000000000001', false, operation, format('UPDATE storage.objects SET metadata=%L::jsonb WHERE id=%L::uuid', '{"fixture":"unsupported replacement"}', '57000000-0000-4000-8000-000000000001'), 0, 'unsupported update/signed-upsert issuance operation');
    checks := checks + 2;
  END LOOP;
  PERFORM pg_temp.f07_probe('authenticated', '17000000-0000-4000-8000-000000000001', false, '', format('DELETE FROM storage.objects WHERE id=%L::uuid', '57000000-0000-4000-8000-000000000001'), 0, 'absent delete operation denied');
  checks := checks + 1;
  -- Cross-bucket moves retain authority on the protected side; lease guards apply too.
  FOR stmt IN SELECT * FROM (VALUES
    ('outsider cannot move photo out', '17000000-0000-4000-8000-000000000004', '57000000-0000-4000-8000-000000000001', 'f07-other', 'moved.jpg', 0),
    ('owner can move photo out with other-bucket permission', '17000000-0000-4000-8000-000000000001', '57000000-0000-4000-8000-000000000001', 'f07-other', 'moved.jpg', 1),
    ('outsider cannot move another bucket into photo', '17000000-0000-4000-8000-000000000004', '57000000-0000-4000-8000-000000000004', 'property-photos', a || 'in.jpg', 0),
    ('owner can move another bucket into owned photo', '17000000-0000-4000-8000-000000000001', '57000000-0000-4000-8000-000000000004', 'property-photos', a || 'in.jpg', 1),
    ('owner cannot move photo into lease', '17000000-0000-4000-8000-000000000001', '57000000-0000-4000-8000-000000000001', 'leases', '27000000-0000-4000-8000-000000000001/signature.png', 0),
    ('owner cannot move immutable lease into photo', '17000000-0000-4000-8000-000000000001', '57000000-0000-4000-8000-000000000005', 'property-photos', a || 'from-lease.jpg', 0)
  ) x(label, subject, id, bucket, destination, allowed) LOOP
    PERFORM pg_temp.f07_probe('authenticated', stmt.subject, false, 'storage.object.move', format('UPDATE storage.objects SET bucket_id=%L,name=%L WHERE id=%L::uuid', stmt.bucket, stmt.destination, stmt.id), stmt.allowed, stmt.label);
    checks := checks + 1;
  END LOOP;
  UPDATE public.properties SET agent_id='17000000-0000-4000-8000-000000000005' WHERE id='47000000-0000-4000-8000-000000000001';
  FOR actor IN SELECT * FROM (VALUES
    ('previous agent', '17000000-0000-4000-8000-000000000002', 0),
    ('new assigned agent', '17000000-0000-4000-8000-000000000005', 1)
  ) x(label, subject, allowed) LOOP
    PERFORM pg_temp.f07_probe('authenticated', actor.subject, false, 'storage.object.upload_update', format('UPDATE storage.objects SET metadata=%L::jsonb WHERE id=%L::uuid', '{"fixture":"reassigned"}', '57000000-0000-4000-8000-000000000001'), actor.allowed, actor.label || ' update after reassignment');
    PERFORM pg_temp.f07_probe('authenticated', actor.subject, false, 'storage.object.delete', format('DELETE FROM storage.objects WHERE id=%L::uuid', '57000000-0000-4000-8000-000000000001'), actor.allowed, actor.label || ' delete after reassignment');
    checks := checks + 2;
  END LOOP;
  PERFORM pg_temp.f07_probe('anon', null, false, 'storage.object.upload', 'INSERT INTO storage.objects(bucket_id,name) VALUES(''f07-other'',''unrelated.jpg'')', 1, 'unrelated bucket insert unchanged');
  PERFORM pg_temp.f07_probe('anon', null, false, 'storage.object.upload_update', 'UPDATE storage.objects SET metadata=''{}'' WHERE bucket_id=''f07-other''', 1, 'unrelated bucket update unchanged');
  PERFORM pg_temp.f07_probe('anon', null, false, 'storage.object.delete', 'DELETE FROM storage.objects WHERE bucket_id=''f07-other''', 1, 'unrelated bucket delete unchanged');
  PERFORM pg_temp.f07_probe('service_role', null, false, '', 'INSERT INTO storage.objects(bucket_id,name) VALUES(''property-photos'',''trusted-server-fixture.jpg'')', 1, 'trusted server insert bypass retained');
  PERFORM pg_temp.f07_probe('service_role', null, false, '', 'UPDATE storage.objects SET metadata=''{}'' WHERE id=''57000000-0000-4000-8000-000000000003''', 1, 'trusted server malformed legacy update retained');
  PERFORM pg_temp.f07_probe('service_role', null, false, '', 'DELETE FROM storage.objects WHERE id=''57000000-0000-4000-8000-000000000003''', 1, 'trusted server cleanup retained');
  checks := checks + 6;
  RAISE NOTICE 'PASS: % property-photo assertions; all probe mutations rolled back', checks;
END $$;
ROLLBACK TO SAVEPOINT f07_property_photos;
RELEASE SAVEPOINT f07_property_photos;
