-- Local-only model of the empty isolated demo, catalog-audited 2026-10-12.
-- Provider Auth/Storage helpers below are test doubles; public DDL is observed.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE SCHEMA lcr_private;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT auth.jwt()->>'role' $$;
CREATE FUNCTION storage.allow_only_operation(text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT $1=current_setting('storage.operation',true) $$;
CREATE FUNCTION storage.allow_any_operation(text[]) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('storage.operation',true)=ANY($1) $$;
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
GRANT USAGE ON SCHEMA auth,storage,lcr_private TO anon,authenticated,service_role;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}',is_anonymous boolean DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean DEFAULT false,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text,owner_id text,metadata jsonb,archived_at timestamptz,is_delete_marker boolean DEFAULT false,UNIQUE(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated;
CREATE PUBLICATION supabase_realtime;
CREATE TYPE public.property_status AS ENUM ('active','rented','paused');
CREATE TYPE public.user_role AS ENUM ('renter','landlord','agent');
CREATE TABLE public.profiles (
  id uuid NOT NULL,
  role user_role DEFAULT 'renter'::user_role NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT profiles_pkey PRIMARY KEY (id)
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.profiles TO service_role;
CREATE TABLE public.properties (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  landlord_id uuid NOT NULL,
  agent_id uuid,
  address text NOT NULL,
  city text NOT NULL,
  latitude double precision,
  longitude double precision,
  property_type text NOT NULL,
  bedrooms integer NOT NULL,
  bathrooms numeric(3,1) NOT NULL,
  monthly_rent_mxn numeric(12,2) NOT NULL,
  status property_status DEFAULT 'active'::property_status NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT properties_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES profiles(id) ON DELETE RESTRICT,
  CONSTRAINT properties_bathrooms_check CHECK ((bathrooms >= (0)::numeric)),
  CONSTRAINT properties_bedrooms_check CHECK ((bedrooms >= 0)),
  CONSTRAINT properties_landlord_id_fkey FOREIGN KEY (landlord_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT properties_monthly_rent_mxn_check CHECK ((monthly_rent_mxn >= (0)::numeric)),
  CONSTRAINT properties_pkey PRIMARY KEY (id)
);
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.properties TO service_role;
CREATE TABLE public.leases (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  property_id uuid NOT NULL,
  renter_id uuid NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text DEFAULT 'pending'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  signature_url text,
  document_url text,
  monthly_rent numeric(12,2),
  deposit_amount numeric(12,2),
  envelope_id text,
  signed_at timestamp with time zone,
  signed_by uuid,
  signed_version_id uuid,
  signature_consent_version text,
  signature_language text,
  signature_consented_at timestamp with time zone,
  CONSTRAINT leases_pkey PRIMARY KEY (id),
  CONSTRAINT leases_property_id_fkey FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT,
  CONSTRAINT leases_renter_id_fkey FOREIGN KEY (renter_id) REFERENCES profiles(id) ON DELETE RESTRICT
);
ALTER TABLE public.leases ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.leases TO service_role;
CREATE TABLE public.payments (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  lease_id uuid NOT NULL,
  lead_id uuid,
  payer_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  amount_mxn numeric(12,2) NOT NULL,
  payment_type text DEFAULT 'deposit'::text NOT NULL,
  status text DEFAULT 'pending'::text NOT NULL,
  stripe_payment_intent_id text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT payments_amount_mxn_check CHECK ((amount_mxn > (0)::numeric)),
  CONSTRAINT payments_lease_id_fkey FOREIGN KEY (lease_id) REFERENCES leases(id) ON DELETE CASCADE,
  CONSTRAINT payments_payer_id_fkey FOREIGN KEY (payer_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT payments_pkey PRIMARY KEY (id),
  CONSTRAINT payments_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES profiles(id) ON DELETE CASCADE
);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.payments TO service_role;
CREATE POLICY "Payers can view own payments" ON public.payments FOR SELECT USING ((auth.uid() = payer_id));
CREATE POLICY "Recipients can view received payments" ON public.payments FOR SELECT USING ((auth.uid() = recipient_id));
