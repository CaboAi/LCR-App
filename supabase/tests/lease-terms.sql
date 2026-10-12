-- Disposable demo only. Caller supplies BEGIN and SET LOCAL lcr.test_project_ref.
-- SAVEPOINT deliberately fails without an outer transaction. All fixtures,
-- adversarial grants, and permissive policies are rolled back at the end.
-- JWT claims below model database actors; this is not a hosted Auth-token test.
SAVEPOINT lease_terms_checks;

DO $$
DECLARE
  owner_id UUID := '6f060000-0000-4000-8000-000000000001';
  agent_id UUID := '6f060000-0000-4000-8000-000000000002';
  renter_id UUID := '6f060000-0000-4000-8000-000000000003';
  outsider_id UUID := '6f060000-0000-4000-8000-000000000004';
  anonymous_id UUID := '6f060000-0000-4000-8000-000000000005';
  property_id UUID := '6f064000-0000-4000-8000-000000000001';
  unlinked_id UUID := '6f064000-0000-4000-8000-000000000002';
  lease_id UUID := '6f062000-0000-4000-8000-000000000001';
  active_id UUID := '6f062000-0000-4000-8000-000000000002';
  attempted_id UUID := '6f062000-0000-4000-8000-000000000003';
  changed_id UUID := '6f062000-0000-4000-8000-000000000004';
  actor RECORD;
  phase INTEGER;
  operation TEXT;
  mutation TEXT;
  field_name TEXT;
  original_rows JSONB;
  current_rows JSONB;
  original_property JSONB;
  affected INTEGER;
  visible INTEGER;
  denied BOOLEAN;
  mutation_checks INTEGER := 0;
  privilege_checks INTEGER := 0;
  parent_checks INTEGER := 0;
  read_checks INTEGER := 0;
BEGIN
  IF current_setting('lcr.test_project_ref', true) IS DISTINCT FROM 'kcabxjlytexswalqdvut' THEN
    RAISE EXCEPTION 'Refusing lease tests without explicit isolated demo project setting';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (owner_id, agent_id, renter_id, outsider_id, anonymous_id))
     OR EXISTS (SELECT 1 FROM public.profiles WHERE id IN (owner_id, agent_id, renter_id, outsider_id, anonymous_id))
     OR EXISTS (SELECT 1 FROM public.properties WHERE id IN (property_id, unlinked_id, changed_id))
     OR EXISTS (SELECT 1 FROM public.leases WHERE id IN (lease_id, active_id, attempted_id, changed_id)) THEN
    RAISE EXCEPTION 'Reserved F06 synthetic IDs already exist; never substitute customer records';
  END IF;
  FOREACH field_name IN ARRAY ARRAY['property_id', 'renter_id'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint c JOIN pg_attribute a
        ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.conrelid = 'public.leases'::regclass AND c.contype = 'f'
        AND cardinality(c.conkey) = 1 AND a.attname = field_name AND c.confdeltype = 'r'
    ) OR EXISTS (
      SELECT 1 FROM pg_constraint c JOIN pg_attribute a
        ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.conrelid = 'public.leases'::regclass AND c.contype = 'f'
        AND cardinality(c.conkey) = 1 AND a.attname = field_name AND c.confdeltype = 'c'
    ) THEN
      RAISE EXCEPTION 'Lease % must use an ON DELETE RESTRICT foreign key', field_name;
    END IF;
  END LOOP;

  INSERT INTO auth.users (id, aud, role)
    SELECT id, 'authenticated', 'authenticated'
    FROM unnest(ARRAY[owner_id, agent_id, renter_id, outsider_id, anonymous_id]) AS id;
  INSERT INTO public.profiles (id, role) VALUES
    (owner_id, 'landlord'), (agent_id, 'agent'), (renter_id, 'renter'),
    (outsider_id, 'renter'), (anonymous_id, 'renter');
  INSERT INTO public.properties
    (id, landlord_id, agent_id, address, city, property_type, bedrooms, bathrooms, monthly_rent_mxn)
    VALUES
    (property_id, owner_id, agent_id, 'Synthetic F06 linked address', 'Synthetic city', 'apartment', 2, 1, 25000),
    (unlinked_id, owner_id, agent_id, 'Synthetic F06 unlinked address', 'Synthetic city', 'apartment', 1, 1, 12000);

  -- Trusted creation and payment-style activation remain supported.
  EXECUTE 'SET LOCAL ROLE service_role';
  INSERT INTO public.leases
    (id, property_id, renter_id, start_date, end_date, status, monthly_rent, deposit_amount, envelope_id)
    VALUES
    (lease_id, property_id, renter_id, '2026-10-01', '2027-10-01', 'pending', 25000, 25000, 'synthetic-f06-pending'),
    (active_id, property_id, renter_id, '2026-10-01', '2027-10-01', 'pending', 25000, 25000, 'synthetic-f06-active');
  UPDATE public.leases SET status = 'active', signed_at = '2026-10-01T12:00:00Z' WHERE id = active_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Trusted activation failed'; END IF;
  EXECUTE 'RESET ROLE';
  SELECT jsonb_agg(to_jsonb(l) ORDER BY l.id) INTO original_rows
    FROM public.leases l WHERE l.id IN (lease_id, active_id);
  SELECT to_jsonb(p) INTO original_property FROM public.properties p WHERE p.id = property_id;
  IF jsonb_array_length(original_rows) <> 2
     OR NOT EXISTS (SELECT 1 FROM public.leases WHERE id = active_id AND status = 'active'
       AND monthly_rent = 25000 AND deposit_amount = 25000 AND signed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Trusted creation/activation state verification failed';
  END IF;

  FOR phase IN 0..1 LOOP
    IF phase = 1 THEN
      -- RLS guards survive restored DML grants and a permissive ALL policy.
      -- Deliberately do NOT restore TRUNCATE: PostgreSQL RLS cannot protect it.
      GRANT SELECT, INSERT, UPDATE, DELETE ON public.leases TO anon, authenticated;
      CREATE POLICY f06_test_allow_all ON public.leases FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
      GRANT SELECT, UPDATE, DELETE ON public.properties TO anon, authenticated;
      CREATE POLICY f06_test_property_all ON public.properties FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
      GRANT SELECT, DELETE ON public.profiles TO anon, authenticated;
      CREATE POLICY f06_test_profile_all ON public.profiles FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
    END IF;
    FOR actor IN SELECT * FROM (VALUES
      ('anonymous', 'anon', NULL::TEXT, false),
      ('anonymous Auth user', 'authenticated', anonymous_id::TEXT, true),
      ('owner', 'authenticated', owner_id::TEXT, false),
      ('agent', 'authenticated', agent_id::TEXT, false),
      ('renter', 'authenticated', renter_id::TEXT, false),
      ('outsider', 'authenticated', outsider_id::TEXT, false)
    ) AS actors(label, db_role, subject, anonymous_user) LOOP
      EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
      PERFORM set_config('request.jwt.claim.sub', coalesce(actor.subject, ''), true);
      PERFORM set_config('request.jwt.claim.role', actor.db_role, true);
      PERFORM set_config('request.jwt.claims', jsonb_build_object('role', actor.db_role,
        'sub', actor.subject, 'is_anonymous', actor.anonymous_user)::TEXT, true);
      IF phase = 0 THEN
        FOREACH operation IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
          IF has_table_privilege(current_user, 'public.leases', operation) THEN
            RAISE EXCEPTION '% retains installed table % privilege', actor.label, operation;
          END IF;
          privilege_checks := privilege_checks + 1;
        END LOOP;
        FOREACH operation IN ARRAY ARRAY['INSERT', 'UPDATE', 'REFERENCES'] LOOP
          IF has_any_column_privilege(current_user, 'public.leases', operation) THEN
            RAISE EXCEPTION '% retains installed column % privilege', actor.label, operation;
          END IF;
          privilege_checks := privilege_checks + 1;
        END LOOP;
      ELSE
        -- This rollback-only broad SELECT tests that DML guards do not suppress
        -- reads. It makes no claim about deployed participant read policies.
        SELECT count(*) INTO visible FROM public.leases WHERE id IN (lease_id, active_id);
        IF visible <> 2 THEN RAISE EXCEPTION '% lost SELECT under the test read policy', actor.label; END IF;
        read_checks := read_checks + 1;
      END IF;

      FOREACH mutation IN ARRAY ARRAY[
        format('INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,status,monthly_rent,deposit_amount) VALUES(%L,%L,%L,%L,%L,%L,1,1)', attempted_id, property_id, renter_id, '2026-10-01', '2027-10-01', 'pending'),
        format('INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,status,monthly_rent,deposit_amount) VALUES(%L,%L,%L,%L,%L,%L,1,1)', attempted_id, property_id, renter_id, '2026-10-01', '2027-10-01', 'active'),
        format('INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,status,monthly_rent,deposit_amount) VALUES(%L,%L,%L,%L,%L,%L,1,1)', attempted_id, property_id, renter_id, '2026-10-01', '2027-10-01', 'sent_for_signature'),
        format('INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,status,monthly_rent,deposit_amount) VALUES(%L,%L,%L,%L,%L,%L,1,1) ON CONFLICT(id) DO UPDATE SET monthly_rent=1,status=%L', lease_id, property_id, renter_id, '2026-10-01', '2027-10-01', 'active', 'active'),
        format('UPDATE public.leases SET monthly_rent=1,deposit_amount=1 WHERE id=%L', lease_id),
        format('UPDATE public.leases SET monthly_rent=NULL,deposit_amount=NULL,envelope_id=NULL,signed_at=NULL WHERE id=%L', active_id),
        format('UPDATE public.leases SET property_id=%L WHERE id=%L', unlinked_id, lease_id),
        format('UPDATE public.leases SET renter_id=%L WHERE id=%L', outsider_id, lease_id),
        format('UPDATE public.leases SET start_date=%L,end_date=%L WHERE id=%L', '2020-01-01', '2099-01-01', lease_id),
        format('UPDATE public.leases SET status=%L WHERE id=%L', 'active', lease_id),
        format('UPDATE public.leases SET envelope_id=%L,signed_at=now() WHERE id=%L', 'forged-envelope', lease_id),
        format('UPDATE public.leases SET id=%L WHERE id=%L', changed_id, lease_id),
        format('UPDATE public.leases SET property_id=NULL,renter_id=NULL,start_date=NULL,end_date=NULL,status=NULL WHERE id=%L', lease_id),
        format('DELETE FROM public.leases WHERE id IN (%L,%L)', lease_id, active_id)
      ] LOOP
        denied := false;
        BEGIN
          EXECUTE mutation;
          GET DIAGNOSTICS affected = ROW_COUNT;
          IF phase = 0 OR affected <> 0 THEN
            RAISE EXCEPTION '% phase % mutation was accepted: %', actor.label, phase, mutation;
          END IF;
          -- Restrictive UPDATE/DELETE can legitimately filter all target rows.
          denied := true;
        EXCEPTION WHEN insufficient_privilege THEN denied := true;
        END;
        IF NOT denied THEN RAISE EXCEPTION 'Mutation denial was not established'; END IF;
        EXECUTE 'RESET ROLE';
        SELECT jsonb_agg(to_jsonb(l) ORDER BY l.id) INTO current_rows
          FROM public.leases l WHERE l.id IN (lease_id, active_id);
        IF current_rows IS DISTINCT FROM original_rows
           OR EXISTS (SELECT 1 FROM public.leases WHERE id IN (attempted_id, changed_id)) THEN
          RAISE EXCEPTION '% phase % changed complete lease row state', actor.label, phase;
        END IF;
        mutation_checks := mutation_checks + 1;
        EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
      END LOOP;
      BEGIN
        TRUNCATE public.leases;
        RAISE EXCEPTION '% TRUNCATE unexpectedly succeeded', actor.label;
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
      mutation_checks := mutation_checks + 1;
      EXECUTE 'RESET ROLE';
      RAISE NOTICE 'PASS: % phase % lease mutation denials and full-row preservation', actor.label, phase;
    END LOOP;
  END LOOP;

  -- Parent authority fields are immutable to clients even on unlinked listings.
  FOR actor IN SELECT * FROM (VALUES
    ('anonymous', 'anon', NULL::TEXT), ('owner', 'authenticated', owner_id::TEXT),
    ('agent', 'authenticated', agent_id::TEXT), ('renter', 'authenticated', renter_id::TEXT),
    ('outsider', 'authenticated', outsider_id::TEXT), ('anonymous Auth user', 'authenticated', anonymous_id::TEXT)
  ) AS actors(label, db_role, subject) LOOP
    EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
    PERFORM set_config('request.jwt.claim.sub', coalesce(actor.subject, ''), true);
    -- A forged JWT role must not replace the actual database role in the guard.
    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('role', 'service_role', 'sub', actor.subject)::TEXT, true);
    FOREACH mutation IN ARRAY ARRAY[
      format('UPDATE public.properties SET landlord_id=%L WHERE id=%L', outsider_id, property_id),
      format('UPDATE public.properties SET agent_id=%L WHERE id=%L', outsider_id, property_id),
      format('UPDATE public.properties SET agent_id=NULL WHERE id=%L', property_id),
      format('UPDATE public.properties SET id=%L WHERE id=%L', changed_id, unlinked_id),
      format('UPDATE public.properties SET landlord_id=%L WHERE id=%L', outsider_id, unlinked_id),
      format('UPDATE public.properties SET agent_id=%L WHERE id=%L', outsider_id, unlinked_id)
    ] LOOP
      BEGIN
        EXECUTE mutation;
        RAISE EXCEPTION '% parent authority mutation unexpectedly succeeded', actor.label;
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
      parent_checks := parent_checks + 1;
    END LOOP;
    FOREACH mutation IN ARRAY ARRAY[
      format('DELETE FROM public.properties WHERE id=%L', property_id),
      format('DELETE FROM public.profiles WHERE id=%L', renter_id),
      format('DELETE FROM public.profiles WHERE id=%L', agent_id),
      format('DELETE FROM public.profiles WHERE id=%L', owner_id)
    ] LOOP
      BEGIN
        EXECUTE mutation;
        RAISE EXCEPTION '% linked parent deletion unexpectedly succeeded', actor.label;
      EXCEPTION WHEN foreign_key_violation THEN NULL;
      END;
      parent_checks := parent_checks + 1;
    END LOOP;
    -- Ordinary edits remain available under deliberately broad test policies.
    UPDATE public.properties SET address='Synthetic ordinary edit', monthly_rent_mxn=26000 WHERE id=property_id;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION '% ordinary property edit blocked', actor.label; END IF;
    parent_checks := parent_checks + 1;
    EXECUTE 'RESET ROLE';
    UPDATE public.properties SET address='Synthetic F06 linked address', monthly_rent_mxn=25000 WHERE id=property_id;
    SELECT jsonb_agg(to_jsonb(l) ORDER BY l.id) INTO current_rows FROM public.leases l WHERE l.id IN (lease_id, active_id);
    IF current_rows IS DISTINCT FROM original_rows THEN RAISE EXCEPTION 'Parent mutation changed lease row state'; END IF;
    IF (SELECT to_jsonb(p) FROM public.properties p WHERE p.id=property_id) IS DISTINCT FROM original_property THEN
      RAISE EXCEPTION 'Parent authority state changed';
    END IF;
  END LOOP;

  EXECUTE 'SET LOCAL ROLE authenticated';
  DELETE FROM public.properties WHERE id=unlinked_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Unlinked property deletion was blocked'; END IF;
  EXECUTE 'RESET ROLE';
  parent_checks := parent_checks + 1;
  EXECUTE 'SET LOCAL ROLE service_role';
  UPDATE public.properties SET landlord_id=outsider_id,agent_id=NULL WHERE id=property_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Trusted parent authority update blocked'; END IF;
  EXECUTE format('UPDATE public.properties SET landlord_id=%L,agent_id=%L WHERE id=%L', owner_id, agent_id, property_id);
  BEGIN
    DELETE FROM public.properties WHERE id=property_id;
    RAISE EXCEPTION 'Trusted linked parent deletion bypassed FK protection';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  DELETE FROM public.leases WHERE id IN (lease_id, active_id);
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 2 THEN RAISE EXCEPTION 'Trusted lease cleanup failed'; END IF;
  DELETE FROM public.properties WHERE id=property_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Trusted ordered parent cleanup failed'; END IF;
  EXECUTE 'RESET ROLE';
  parent_checks := parent_checks + 4;
  RAISE NOTICE 'PASS: % privilege checks, % lease mutation/full-row checks, % broad-policy read checks, % parent checks; trusted create/update/delete supported',
    privilege_checks, mutation_checks, read_checks, parent_checks;
END $$;

ROLLBACK TO SAVEPOINT lease_terms_checks;
RELEASE SAVEPOINT lease_terms_checks;
