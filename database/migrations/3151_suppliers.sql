BEGIN;
CREATE TABLE public.suppliers (
 supplier_number text PRIMARY KEY, person_id text NOT NULL, company_name text NOT NULL,
 is_collective boolean NOT NULL, data jsonb NOT NULL, contacts jsonb NOT NULL DEFAULT '[]', addresses jsonb NOT NULL DEFAULT '[]', synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX suppliers_person_idx ON public.suppliers(person_id);
CREATE TABLE public.supplier_purchasing (
 cid text NOT NULL, cgid text NOT NULL, purchasing_id text NOT NULL, person_id text,
 supplier_number text REFERENCES public.suppliers(supplier_number) ON DELETE SET NULL,
 match_state text NOT NULL CHECK(match_state IN ('exact','person_only','ambiguous','unmatched')),
 data jsonb NOT NULL, PRIMARY KEY(cid,cgid,purchasing_id)
);
CREATE INDEX supplier_purchasing_supplier_idx ON public.supplier_purchasing(supplier_number);
CREATE TABLE public.supplier_schedule (
 id integer PRIMARY KEY CHECK(id=1), automatic boolean NOT NULL DEFAULT false,
 interval_minutes integer NOT NULL DEFAULT 60 CHECK(interval_minutes IN (15,30,60,120,240,720,1440)), next_run timestamptz
);
INSERT INTO public.supplier_schedule(id) VALUES(1);
CREATE TABLE public.supplier_sync_runs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 mode text NOT NULL, actor_id bigint, status text NOT NULL CHECK(status IN ('running','success','error')),
 counts jsonb, error text
);
INSERT INTO public.crm_modules(module_key,enabled) VALUES('suppliers',false);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.suppliers,public.supplier_purchasing TO khcrm_app;
GRANT SELECT,UPDATE ON public.supplier_schedule TO khcrm_app;
GRANT SELECT,INSERT,UPDATE ON public.supplier_sync_runs TO khcrm_app;
GRANT USAGE,SELECT ON SEQUENCE public.supplier_sync_runs_id_seq TO khcrm_app;
COMMIT;
