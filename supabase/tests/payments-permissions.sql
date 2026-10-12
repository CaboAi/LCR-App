-- Run only against the explicitly selected disposable LCR demo database.
-- The caller supplies BEGIN and SET LOCAL lcr.test_project_ref.
SAVEPOINT payment_permission_checks;

DO $$
DECLARE
  actor RECORD;
  operation TEXT;
  expected_count INTEGER;
  actual_count INTEGER;
  payment_id UUID := '30000000-0000-4000-8000-000000000001';
  payer_id UUID := '10000000-0000-4000-8000-000000000001';
  recipient_id UUID := '10000000-0000-4000-8000-000000000002';
  lease_id UUID := '20000000-0000-4000-8000-000000000001';
  original_row JSONB;
  current_row JSONB;
  mutation TEXT;
BEGIN
  IF current_setting('lcr.test_project_ref', true) IS DISTINCT FROM 'kcabxjlytexswalqdvut' THEN
    RAISE EXCEPTION 'Refusing test without explicit isolated demo project setting';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = payer_id)
     OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = recipient_id)
     OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = '10000000-0000-4000-8000-000000000003')
     OR NOT EXISTS (SELECT 1 FROM public.leases WHERE id = lease_id) THEN
    RAISE EXCEPTION 'Missing synthetic profile/lease fixtures; do not substitute customer records';
  END IF;
  IF EXISTS (SELECT 1 FROM public.payments WHERE id IN (payment_id, '30000000-0000-4000-8000-000000000002')) THEN
    RAISE EXCEPTION 'Reserved synthetic payment IDs already exist';
  END IF;

  EXECUTE 'SET LOCAL ROLE service_role';
  INSERT INTO public.payments (id, lease_id, payer_id, recipient_id, amount_mxn)
  VALUES (payment_id, lease_id, payer_id, recipient_id, 12000);
  UPDATE public.payments SET amount_mxn = 12500 WHERE id = payment_id;
  GET DIAGNOSTICS actual_count = ROW_COUNT;
  IF actual_count <> 1 THEN
    RAISE EXCEPTION 'Trusted server update did not affect the synthetic payment';
  END IF;
  EXECUTE 'RESET ROLE';
  SELECT to_jsonb(p) INTO original_row FROM public.payments p WHERE p.id = payment_id;
  IF original_row->>'amount_mxn' IS NULL OR (original_row->>'amount_mxn')::NUMERIC <> 12500 THEN
    RAISE EXCEPTION 'Trusted server create/update verification failed';
  END IF;
  RAISE NOTICE 'PASS: trusted server create/update';

  FOR actor IN SELECT * FROM (VALUES
    ('anonymous', 'anon', NULL::TEXT, 0),
    ('payer', 'authenticated', payer_id::TEXT, 1),
    ('recipient', 'authenticated', recipient_id::TEXT, 1),
    ('outsider', 'authenticated', '10000000-0000-4000-8000-000000000003', 0)
  ) AS actors(label, db_role, subject, visible_rows) LOOP
    EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
    PERFORM set_config('request.jwt.claim.sub', coalesce(actor.subject, ''), true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('role', actor.db_role, 'sub', actor.subject)::TEXT, true);
    BEGIN
      SELECT count(*) INTO actual_count FROM public.payments WHERE id = payment_id;
    EXCEPTION WHEN insufficient_privilege THEN
      IF actor.db_role <> 'anon' THEN
        RAISE EXCEPTION '% lost required participant SELECT access', actor.label;
      END IF;
      actual_count := 0;
    END;
    expected_count := actor.visible_rows;
    IF actual_count <> expected_count THEN
      RAISE EXCEPTION '% SELECT returned % rows; expected %', actor.label, actual_count, expected_count;
    END IF;

    FOREACH operation IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'] LOOP
      IF has_table_privilege(current_user, 'public.payments', operation) THEN
        RAISE EXCEPTION '% retains table % privilege', actor.label, operation;
      END IF;
    END LOOP;
    FOREACH operation IN ARRAY ARRAY['INSERT', 'UPDATE'] LOOP
      IF has_any_column_privilege(current_user, 'public.payments', operation) THEN
        RAISE EXCEPTION '% retains column % privilege', actor.label, operation;
      END IF;
    END LOOP;

    FOREACH mutation IN ARRAY ARRAY[
      format('INSERT INTO public.payments (id, lease_id, payer_id, recipient_id, amount_mxn, status) VALUES (%L, %L, %L, %L, 1, %L)',
        '30000000-0000-4000-8000-000000000002', lease_id, payer_id, recipient_id, 'completed'),
      format('INSERT INTO public.payments (id, lease_id, payer_id, recipient_id, amount_mxn, status) VALUES (%L, %L, %L, %L, 1, %L) ON CONFLICT (id) DO UPDATE SET status = excluded.status, amount_mxn = excluded.amount_mxn',
        payment_id, lease_id, payer_id, recipient_id, 'completed'),
      format('UPDATE public.payments SET status = %L, amount_mxn = 1, recipient_id = %L, lease_id = %L WHERE id = %L',
        'completed', payer_id, lease_id, payment_id),
      format('DELETE FROM public.payments WHERE id = %L', payment_id),
      'TRUNCATE public.payments'
    ] LOOP
      BEGIN
        EXECUTE mutation;
        RAISE EXCEPTION '% mutation was accepted; expected insufficient_privilege', actor.label;
      EXCEPTION WHEN insufficient_privilege THEN
        NULL;
      END;
      EXECUTE 'RESET ROLE';
      SELECT to_jsonb(p) INTO current_row FROM public.payments p WHERE p.id = payment_id;
      IF current_row IS DISTINCT FROM original_row
         OR EXISTS (SELECT 1 FROM public.payments WHERE id = '30000000-0000-4000-8000-000000000002') THEN
        RAISE EXCEPTION '% mutation changed synthetic settlement records', actor.label;
      END IF;
      EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
    END LOOP;
    EXECUTE 'RESET ROLE';
    RAISE NOTICE 'PASS: % read scope; no table/column mutation privileges; writes denied; records unchanged', actor.label;
  END LOOP;
END $$;

ROLLBACK TO SAVEPOINT payment_permission_checks;
RELEASE SAVEPOINT payment_permission_checks;
