BEGIN;
SET LOCAL lock_timeout='5s';
-- Keep active cache and all existing integrations unchanged; archive removed contacts separately.
CREATE TABLE IF NOT EXISTS public.outlook_contacts_inactive (
 graph_id text PRIMARY KEY, folder text NOT NULL, display_name text NOT NULL,
 company text NOT NULL, data jsonb NOT NULL, crm_position varchar(255),
 inactive_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS outlook_contacts_inactive_date_idx ON public.outlook_contacts_inactive(inactive_at);
CREATE OR REPLACE VIEW public.outlook_contacts_all AS
 SELECT graph_id,folder,display_name,company,data,crm_position,NULL::timestamptz AS inactive_at
 FROM public.outlook_contacts_cache
 UNION ALL
 SELECT a.graph_id,a.folder,a.display_name,a.company,a.data,a.crm_position,a.inactive_at
 FROM public.outlook_contacts_inactive a
 WHERE NOT EXISTS (SELECT 1 FROM public.outlook_contacts_cache c WHERE c.graph_id=a.graph_id);
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS contact_name_snapshot text;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.outlook_contacts_inactive TO khcrm_app;
GRANT SELECT ON public.outlook_contacts_all TO khcrm_app;
-- SECURITY DEFINER functions deliberately avoid granting general DELETE on ERP contacts or qualifications.
-- The application still performs admin authorization, batch confirmation and advisory locking.
CREATE OR REPLACE FUNCTION public.khcrm_purge_inactive_easytec(p_id bigint,p_actor bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v_name text;
BEGIN
 PERFORM pg_advisory_xact_lock(812028);
 PERFORM pg_advisory_xact_lock(812027);
 SELECT COALESCE(NULLIF(display_name,''),concat_ws(' ',first_name,last_name)) INTO v_name
 FROM public.contacts WHERE id=p_id AND source='easytec' AND easytec_inactive_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.activities SET contact_name_snapshot=v_name,contact_id=NULL WHERE contact_id=p_id;
 DELETE FROM public.contacts WHERE id=p_id AND source='easytec' AND easytec_inactive_at IS NOT NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.contact_management_history(actor_id,action,status,details) VALUES(p_actor,'easytec_inactive_purge','success',jsonb_build_object('source','easytec','contact_id',p_id::text));
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.khcrm_purge_inactive_easytec(bigint,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.khcrm_purge_inactive_easytec(bigint,bigint) TO khcrm_app;
CREATE OR REPLACE FUNCTION public.khcrm_purge_inactive_outlook(p_id text,p_actor bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(31470029);
 PERFORM pg_advisory_xact_lock(31480029);
 PERFORM pg_advisory_xact_lock(315401);
 PERFORM 1 FROM public.outlook_contacts_inactive a WHERE a.graph_id=p_id AND NOT EXISTS(SELECT 1 FROM public.outlook_contacts_cache c WHERE c.graph_id=a.graph_id) FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM public.outlook_customer_matches WHERE graph_id=p_id;
 DELETE FROM public.outlook_contact_qualification WHERE graph_id=p_id;
 DELETE FROM public.contact_partner_links WHERE graph_id=p_id;
 DELETE FROM public.prospect_contact_links WHERE graph_id=p_id;
 DELETE FROM public.contact_duplicate_links WHERE duplicate_id=p_id OR primary_id=p_id;
 DELETE FROM public.outlook_contacts_inactive WHERE graph_id=p_id;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.contact_management_history(graph_id,actor_id,action,status,details) VALUES(p_id,p_actor,'outlook_inactive_purge','success',jsonb_build_object('source','outlook'));
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.khcrm_purge_inactive_outlook(text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.khcrm_purge_inactive_outlook(text,bigint) TO khcrm_app;
-- Source of truth is the Public Folder; no writeback from CRM while this workflow is in use.
UPDATE public.contact_management_settings SET graph_write=false WHERE id=1;
COMMIT;
