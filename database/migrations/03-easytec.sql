BEGIN;

ALTER TABLE customers
    ADD COLUMN IF NOT EXISTS easytec_person_id TEXT,
    ADD COLUMN IF NOT EXISTS easytec_data JSONB,
    ADD COLUMN IF NOT EXISTS easytec_synced_at TIMESTAMPTZ;

ALTER TABLE contacts
    ADD COLUMN IF NOT EXISTS source VARCHAR(30)
        DEFAULT 'manual',
    ADD COLUMN IF NOT EXISTS easytec_person_id TEXT,
    ADD COLUMN IF NOT EXISTS easytec_data JSONB,
    ADD COLUMN IF NOT EXISTS easytec_synced_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS display_name TEXT;

ALTER TABLE contacts
    DROP CONSTRAINT IF EXISTS contacts_external_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS
    idx_contacts_customer_external
    ON contacts(customer_id, external_id);

CREATE INDEX IF NOT EXISTS
    idx_customers_easytec_person
    ON customers(easytec_person_id);

CREATE TABLE IF NOT EXISTS easytec_sync_log (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id),
    started_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ,
    status VARCHAR(30) NOT NULL,
    statistics JSONB,
    error_message TEXT
);

GRANT SELECT, INSERT, UPDATE
    ON customers, contacts, easytec_sync_log
    TO khcrm_app;

GRANT USAGE, SELECT
    ON SEQUENCE customers_id_seq,
                contacts_id_seq,
                easytec_sync_log_id_seq
    TO khcrm_app;

COMMIT;
