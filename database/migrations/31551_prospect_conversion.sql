BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE public.easytec_prospects ADD COLUMN IF NOT EXISTS converted_on date, ADD COLUMN IF NOT EXISTS converted_customer_id bigint REFERENCES public.customers(id) ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS conversion_updated_at timestamptz, ADD COLUMN IF NOT EXISTS conversion_updated_by bigint;
CREATE INDEX IF NOT EXISTS easytec_prospects_converted_customer_idx ON public.easytec_prospects(converted_customer_id) WHERE converted_customer_id IS NOT NULL;
COMMIT;
