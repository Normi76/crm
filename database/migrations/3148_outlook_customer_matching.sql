BEGIN;
CREATE TABLE public.outlook_customer_matches (
 graph_id text PRIMARY KEY, customer_id bigint REFERENCES public.customers(id) ON DELETE SET NULL,
 state text NOT NULL CHECK(state IN ('suggested','confirmed','rejected')),
 score integer NOT NULL CHECK(score BETWEEN 0 AND 100), reasons jsonb NOT NULL DEFAULT '[]',
 duplicate_ids jsonb NOT NULL DEFAULT '[]', revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by bigint,
 CHECK(state <> 'rejected' OR customer_id IS NULL)
);
CREATE INDEX outlook_customer_matches_customer_idx ON public.outlook_customer_matches(customer_id);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.outlook_customer_matches TO khcrm_app;
COMMIT;
