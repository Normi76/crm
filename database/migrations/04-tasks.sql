BEGIN;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS created_by bigint REFERENCES users(id), ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_user ON tasks(assigned_user_id);
ALTER TABLE tasks ADD CONSTRAINT tasks_valid_status CHECK(status IN ('open','in_progress','completed','cancelled'));
ALTER TABLE tasks ADD CONSTRAINT tasks_valid_priority CHECK(priority IN ('low','normal','high','urgent'));
GRANT SELECT,INSERT,UPDATE,DELETE ON tasks TO khcrm_app;
GRANT USAGE,SELECT ON SEQUENCE tasks_id_seq TO khcrm_app;
COMMIT;
