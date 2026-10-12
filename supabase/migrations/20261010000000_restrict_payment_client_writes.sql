-- Payment settlement writes belong to trusted server code, not client sessions.
DROP POLICY IF EXISTS "Service role can insert payments" ON public.payments;
DROP POLICY IF EXISTS "Service role can update payments" ON public.payments;

REVOKE ALL PRIVILEGES ON TABLE public.payments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.payments TO authenticated;

DO $$
DECLARE
  client_role TEXT;
  operation TEXT;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.payments'::regclass)
     OR EXISTS (
       SELECT 1 FROM pg_policy
       WHERE polrelid = 'public.payments'::regclass AND polcmd <> 'r'
     ) THEN
    RAISE EXCEPTION 'Payment RLS must be enabled with SELECT-only policies';
  END IF;

  FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    FOREACH operation IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
      IF has_table_privilege(client_role, 'public.payments', operation) THEN
        RAISE EXCEPTION '% retains effective payment % privilege', client_role, operation;
      END IF;
    END LOOP;
    FOREACH operation IN ARRAY ARRAY['INSERT', 'UPDATE', 'REFERENCES'] LOOP
      IF has_any_column_privilege(client_role, 'public.payments', operation) THEN
        RAISE EXCEPTION '% retains effective payment column % privilege', client_role, operation;
      END IF;
    END LOOP;
  END LOOP;

  IF has_table_privilege('anon', 'public.payments', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.payments', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.payments', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.payments', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.payments', 'UPDATE') THEN
    RAISE EXCEPTION 'Unexpected payment reader/server grants; inspect before proceeding';
  END IF;
END $$;
