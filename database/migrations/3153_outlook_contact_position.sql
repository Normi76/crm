BEGIN;
ALTER TABLE public.outlook_contacts_cache ADD COLUMN IF NOT EXISTS crm_position varchar(255);
COMMIT;
