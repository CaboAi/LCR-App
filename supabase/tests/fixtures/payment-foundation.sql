-- F01 isolated demo fixture, not a production migration or full app baseline.
-- Exact table/type definitions from 20260212151500_fresh_start.sql,
-- followed by 20260214200000_create_payments_table.sql.
-- Run only in a transaction on empty kcabxjlytexswalqdvut; repair before commit.
DO $$ BEGIN
  IF current_setting('lcr.test_project_ref', true) IS DISTINCT FROM 'kcabxjlytexswalqdvut'
     OR EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public') THEN
    RAISE EXCEPTION 'Fixture requires explicit isolated demo ref and empty public schema';
  END IF;
END $$;
CREATE TYPE public.user_role AS ENUM ('renter', 'landlord', 'agent');
CREATE TYPE public.property_status AS ENUM ('active', 'rented', 'paused');

-- 2. Create profiles table
CREATE TABLE public.profiles (
  id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'renter',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Create properties table
CREATE TABLE public.properties (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  property_type TEXT NOT NULL,
  bedrooms INTEGER NOT NULL CHECK (bedrooms >= 0),
  bathrooms NUMERIC(3, 1) NOT NULL CHECK (bathrooms >= 0),
  monthly_rent_mxn NUMERIC(12, 2) NOT NULL CHECK (monthly_rent_mxn >= 0),
  status public.property_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;

-- 4. Create leases table
CREATE TABLE public.leases (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
    renter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id)
);
ALTER TABLE public.leases ENABLE ROW LEVEL SECURITY;


-- Create payments table for tracking deposit and rent payments
CREATE TABLE public.payments (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES public.leases(id) ON DELETE CASCADE,
  lead_id UUID,
  payer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_mxn NUMERIC(12, 2) NOT NULL CHECK (amount_mxn > 0),
  payment_type TEXT NOT NULL DEFAULT 'deposit',
  status TEXT NOT NULL DEFAULT 'pending',
  stripe_payment_intent_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id)
);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Payers can view their own payments
CREATE POLICY "Payers can view own payments"
  ON public.payments FOR SELECT
  USING (auth.uid() = payer_id);

-- Recipients can view payments sent to them
CREATE POLICY "Recipients can view received payments"
  ON public.payments FOR SELECT
  USING (auth.uid() = recipient_id);

-- Service role can insert/update (Edge Functions use service role)
CREATE POLICY "Service role can insert payments"
  ON public.payments FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Service role can update payments"
  ON public.payments FOR UPDATE
  USING (true);

-- Add 'Deposit Paid' to lead_status enum (safe no-op if enum or value doesn't exist)
DO $$
BEGIN
  ALTER TYPE public.lead_status ADD VALUE IF NOT EXISTS 'Deposit Paid' AFTER 'Lease Sent';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- Indexes for common queries
CREATE INDEX idx_payments_lease_id ON public.payments(lease_id);
CREATE INDEX idx_payments_payer_id ON public.payments(payer_id);
CREATE INDEX idx_payments_status ON public.payments(status);

REVOKE ALL PRIVILEGES ON TABLE public.profiles, public.properties, public.leases FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.profiles, public.properties, public.leases TO service_role;
