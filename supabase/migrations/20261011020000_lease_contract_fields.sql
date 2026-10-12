-- Existing historical definitions, added safely to the focused demo foundation.
-- Do not invent agreed amounts or signature dates for existing records.
ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS monthly_rent numeric(12, 2),
  ADD COLUMN IF NOT EXISTS deposit_amount numeric(12, 2),
  ADD COLUMN IF NOT EXISTS envelope_id text,
  ADD COLUMN IF NOT EXISTS signed_at timestamptz;
