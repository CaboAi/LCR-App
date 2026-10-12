-- Run after this step's migration, within a rollback-only synthetic transaction.
SAVEPOINT f04_lease_download_tests;
DO $$ BEGIN
  IF current_setting('lcr.test_project_ref', true) IS DISTINCT FROM 'kcabxjlytexswalqdvut' THEN
    RAISE EXCEPTION 'Lease tests require explicit isolated demo project';
  END IF;
END $$;
INSERT INTO auth.users (id,aud,role)
SELECT ('14000000-0000-4000-8000-00000000000' || n)::uuid,'authenticated','authenticated'
FROM generate_series(1,4) n;
INSERT INTO public.profiles(id)
SELECT id FROM auth.users WHERE id::text LIKE '14000000-0000-4000-8000-%';
INSERT INTO public.properties (id,landlord_id,agent_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn)
VALUES ('44000000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000002','Synthetic F04','Synthetic','apartment',1,1,12000);
INSERT INTO public.leases (id,property_id,renter_id,start_date,end_date)
VALUES ('24000000-0000-4000-8000-000000000001','44000000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000003','2026-10-01','2026-11-01');
INSERT INTO storage.buckets(id,name,public) VALUES ('f04-other','f04-other',false);
INSERT INTO storage.objects(bucket_id,name) VALUES
 ('leases','24000000-0000-4000-8000-000000000001/lease-signed.pdf'),
 ('leases','24000000-0000-4000-8000-000000000001/signature.png'),
 ('leases','24000000-0000-4000-8000-000000000099/lease-signed.pdf'),
 ('leases','invalid/lease-signed.pdf'),
 ('leases','24000000-0000-4000-8000-000000000001/nested/lease-signed.pdf'),
 ('f04-other','probe.txt');

-- Deliberately broad policy proves the restrictive guard closes OR bypasses.
CREATE POLICY "F04 rollback broad read" ON storage.objects FOR SELECT TO PUBLIC USING (true);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
DO $$ BEGIN
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id='leases') <> 2 THEN RAISE EXCEPTION 'Owner read failed'; END IF;
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id='f04-other') <> 1 THEN RAISE EXCEPTION 'Other bucket changed'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
DO $$ BEGIN
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id='leases') <> 2 THEN RAISE EXCEPTION 'Assigned agent read failed'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
DO $$ BEGIN
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id='leases') <> 2 THEN RAISE EXCEPTION 'Renter read failed'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='leases') THEN RAISE EXCEPTION 'Outsider read bypass'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":true}',true);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='leases') THEN RAISE EXCEPTION 'Anonymous user read bypass'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims','{"role":"anon"}',true);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='leases') THEN RAISE EXCEPTION 'Anon read bypass'; END IF;
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id='f04-other') <> 1 THEN RAISE EXCEPTION 'Other anon bucket changed'; END IF;
END $$;
RESET ROLE;
ROLLBACK TO SAVEPOINT f04_lease_download_tests;
RELEASE SAVEPOINT f04_lease_download_tests;
