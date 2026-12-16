BEGIN;
CREATE TABLE IF NOT EXISTS public.supplier_order_statistics (
 cid text NOT NULL,cgid text NOT NULL,purchasing_id text NOT NULL,order_type text NOT NULL,
 period integer NOT NULL CHECK(period BETWEEN 190001 AND 999912 AND period%100 BETWEEN 1 AND 12),
 orders bigint,volume numeric,source_rows bigint NOT NULL,missing bigint NOT NULL,
 PRIMARY KEY(cid,cgid,purchasing_id,order_type,period)
);
CREATE INDEX IF NOT EXISTS supplier_order_stats_period_idx ON public.supplier_order_statistics(period);
-- Manual associations survive source refreshes, including temporary missing masters.
CREATE TABLE IF NOT EXISTS public.supplier_statistics_links (
 cid text NOT NULL,cgid text NOT NULL,purchasing_id text NOT NULL,
 supplier_number text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),actor_id bigint,
 PRIMARY KEY(cid,cgid,purchasing_id)
);
GRANT SELECT,INSERT,DELETE ON public.supplier_order_statistics TO khcrm_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.supplier_statistics_links TO khcrm_app;
COMMIT;
