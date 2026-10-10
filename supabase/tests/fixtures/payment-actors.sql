-- Synthetic, initially non-login actors for the isolated F01 test project.
DO $$ BEGIN
  IF current_setting('lcr.test_project_ref', true) IS DISTINCT FROM 'kcabxjlytexswalqdvut'
     OR EXISTS (SELECT 1 FROM auth.users) THEN
    RAISE EXCEPTION 'Actor fixture requires explicit isolated demo ref and empty Auth users';
  END IF;
END $$;

INSERT INTO auth.users (id, aud, role)
SELECT id::uuid, 'authenticated', 'authenticated'
FROM (VALUES
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003')
) AS actors(id);

INSERT INTO public.profiles (id)
SELECT id FROM auth.users;

INSERT INTO public.properties (
  id, landlord_id, address, city, property_type, bedrooms, bathrooms, monthly_rent_mxn
) VALUES (
  '40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'Synthetic F01 test address', 'Synthetic test city', 'apartment', 2, 1, 12000
);

INSERT INTO public.leases (id, property_id, renter_id, start_date, end_date)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '2026-10-01', '2026-10-31'
);
