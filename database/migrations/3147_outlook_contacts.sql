BEGIN;
CREATE TABLE public.outlook_contacts_cache(graph_id text PRIMARY KEY,folder text NOT NULL,display_name text NOT NULL,company text NOT NULL,data jsonb NOT NULL);
CREATE TABLE public.outlook_contacts_schedule(id integer PRIMARY KEY CHECK(id=1),automatic boolean NOT NULL DEFAULT false,interval_minutes integer NOT NULL DEFAULT 60 CHECK(interval_minutes IN(15,30,60,120,240,720,1440)),next_run timestamptz,last_success timestamptz);
CREATE TABLE public.outlook_contacts_log(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,trigger text NOT NULL CHECK(trigger IN('manual','automatic')),actor bigint,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,status text NOT NULL CHECK(status IN('running','success','error')),contact_count integer,folder_count integer,changed_count integer,deleted_count integer,error_message text);
INSERT INTO public.outlook_contacts_schedule(id) VALUES(1);
INSERT INTO public.crm_modules(module_key,enabled) VALUES('outlook_contacts',false);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.outlook_contacts_cache,public.outlook_contacts_schedule,public.outlook_contacts_log TO khcrm_app;
GRANT USAGE,SELECT ON SEQUENCE public.outlook_contacts_log_id_seq TO khcrm_app;
COMMIT;
