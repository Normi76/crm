BEGIN;
CREATE TABLE public.outlook_matching_settings (
 id integer PRIMARY KEY CHECK(id=1), automatic boolean NOT NULL DEFAULT false,
 auto_confirm boolean NOT NULL DEFAULT false CHECK(NOT auto_confirm OR automatic),
 last_run timestamptz, last_error text, last_auto_confirmed integer NOT NULL DEFAULT 0
);
INSERT INTO public.outlook_matching_settings(id) VALUES(1);
GRANT SELECT,UPDATE ON public.outlook_matching_settings TO khcrm_app;
COMMIT;
