-- DESTRUCTIVE: review and approve before applying. No CASCADE is intentional.
-- Table policies, indexes, constraints and grants disappear with the table.
DROP TABLE public.payments;
ALTER TABLE public.leases DROP COLUMN deposit_amount;

-- Remove obsolete events so historical notifications cannot advertise collection.
DELETE FROM public.notifications WHERE type IN ('deposit_confirmed','deposit_received');
UPDATE public.leads SET status='Lease Sent' WHERE status::text='Deposit Paid';

-- Preserve commission records. They represent off-platform agreements only.
COMMENT ON TABLE public.commissions IS 'Expected commission records; LCR never holds or transfers funds.';
