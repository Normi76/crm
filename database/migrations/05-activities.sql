BEGIN;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now(), ADD COLUMN IF NOT EXISTS followup_task_id bigint REFERENCES tasks(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_activities_date ON activities(activity_date DESC);
GRANT SELECT,INSERT,UPDATE,DELETE ON activities TO khcrm_app;
GRANT USAGE,SELECT ON SEQUENCE activities_id_seq TO khcrm_app;
COMMIT;
