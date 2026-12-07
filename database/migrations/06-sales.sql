BEGIN;
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS created_by bigint REFERENCES users(id), ADD COLUMN IF NOT EXISTS easytec_offer_number varchar(100), ADD COLUMN IF NOT EXISTS closed_at timestamptz, ADD COLUMN IF NOT EXISTS lost_reason text;
CREATE TABLE IF NOT EXISTS opportunity_history(id bigserial PRIMARY KEY, opportunity_id bigint NOT NULL REFERENCES opportunities(id) ON DELETE RESTRICT, user_id bigint REFERENCES users(id), old_stage varchar(50), new_stage varchar(50) NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_opportunity_history ON opportunity_history(opportunity_id,created_at);
CREATE INDEX IF NOT EXISTS idx_opportunity_stage ON opportunities(stage);
GRANT SELECT,INSERT,UPDATE ON opportunities TO khcrm_app;
GRANT SELECT,INSERT ON opportunity_history TO khcrm_app;
GRANT USAGE,SELECT ON SEQUENCE opportunities_id_seq,opportunity_history_id_seq TO khcrm_app;
COMMIT;
