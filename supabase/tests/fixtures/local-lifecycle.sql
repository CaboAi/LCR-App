-- Minimal local PostgreSQL model of Auth/Storage; no hosted connections.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE SCHEMA lcr_private;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
  $$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT (auth.jwt()->>'sub')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT auth.jwt()->>'role' $$;
CREATE FUNCTION storage.allow_only_operation(text) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT $1=current_setting('storage.operation',true) $$;
GRANT USAGE ON SCHEMA auth,storage,lcr_private TO anon,authenticated;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id),role text,full_name text);
CREATE TABLE public.properties(id uuid PRIMARY KEY,landlord_id uuid REFERENCES public.profiles(id),agent_id uuid REFERENCES public.profiles(id),address text,city text,monthly_rent_mxn numeric,status text DEFAULT 'active',updated_at timestamptz);
CREATE TABLE public.leases(id uuid PRIMARY KEY,property_id uuid REFERENCES public.properties(id),renter_id uuid REFERENCES public.profiles(id),monthly_rent numeric,deposit_amount numeric,start_date date,end_date date,status text,signature_url text,document_url text,signed_at timestamptz,updated_at timestamptz);
CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text,owner_id text,metadata jsonb,archived_at timestamptz,is_delete_marker boolean DEFAULT false,UNIQUE(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated;
CREATE TABLE public.payments(id uuid PRIMARY KEY,lease_id uuid REFERENCES public.leases(id));
CREATE TABLE public.notifications(id uuid DEFAULT gen_random_uuid(),type text);
CREATE TYPE public.lead_status AS ENUM ('Interested','Contacted','Viewing Scheduled','Lease Sent','Deposit Paid');
CREATE TABLE public.leads(id uuid DEFAULT gen_random_uuid(),status public.lead_status DEFAULT 'Interested');
CREATE TABLE public.commissions(id uuid DEFAULT gen_random_uuid(),lease_id uuid,agent_id uuid,amount_mxn numeric,status text,paid_at timestamptz,created_at timestamptz DEFAULT now());
GRANT SELECT ON public.leases,public.properties TO authenticated;
