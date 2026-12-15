BEGIN;
CREATE TABLE public.outlook_contact_qualification (
 graph_id text PRIMARY KEY, category text NOT NULL CHECK(category IN ('unreviewed','customer','prospect','supplier','partner','private','irrelevant')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),updated_at timestamptz NOT NULL DEFAULT now(),updated_by bigint
);
CREATE INDEX outlook_contact_qualification_category_idx ON public.outlook_contact_qualification(category);
GRANT SELECT,INSERT,UPDATE ON public.outlook_contact_qualification TO khcrm_app;
COMMIT;
