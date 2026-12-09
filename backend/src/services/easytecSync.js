import pool from "../database/pool.js";
import { readEasyTec } from "./easytecReader.js";

let running = false;

function validate(data) {
    const numbers = new Set();
    const contactKeys = new Set();

    for (const customer of data.customers) {
        if (
            !customer.customer_number ||
            !customer.company_name
        ) {
            throw new Error(
                "Kundendatensatz ohne Nummer oder Firmenname"
            );
        }

        if (numbers.has(customer.customer_number)) {
            throw new Error(
                "Doppelte Kundennummer: " +
                customer.customer_number
            );
        }

        numbers.add(customer.customer_number);
    }

    for (const contact of data.contacts) {
        if (
            !contact.external_id ||
            !numbers.has(contact.customer_number)
        ) {
            throw new Error(
                "Ungültige Ansprechpartnerzuordnung"
            );
        }

        const key = JSON.stringify([
            contact.customer_number,
            contact.external_id
        ]);

        if (contactKeys.has(key)) {
            throw new Error(
                "Doppelte Ansprechpartnerzuordnung"
            );
        }

        contactKeys.add(key);
    }

    if (!data.customers.length) {
        throw new Error(
            "EasyTec hat keine Kunden geliefert"
        );
    }
}

function displayName(contact) {
    const names = [
        contact.name1,
        contact.name2,
        contact.name3
    ].filter(Boolean);

    if (
        contact.name1 &&
        contact.name2 &&
        contact.company_name &&
        contact.name1.toLowerCase() ===
            contact.company_name.toLowerCase()
    ) {
        return [
            contact.name2,
            contact.name3
        ].filter(Boolean).join(" ");
    }

    return names.join(" ") || "Unbenannter Kontakt";
}

async function createPlan(db, data) {
    const result = await db.query(`
        SELECT
            id,
            customer_number,
            external_id,
            source,
            easytec_data
        FROM customers
    `);

    const existing = new Map(
        result.rows.map(row => [
            row.customer_number,
            row
        ])
    );

    const contacts = await db.query(`
        SELECT
            customer_id,
            external_id,
            source,
            easytec_data, easytec_inactive_at
        FROM contacts
        WHERE external_id IS NOT NULL
    `);

    const existingContacts = new Map(
        contacts.rows.map(row => [
            JSON.stringify([
                String(row.customer_id),
                row.external_id
            ]),
            row
        ])
    );

    const stats = {
        customersTotal: data.customers.length,
        contactsTotal: data.contacts.length,
        customersNew: 0,
        customersExisting: 0,
        customersChanged: 0,
        customersUnchanged: 0,
        customersConflicts: 0,
        contactsNew: 0,
        contactsChanged: 0,
        contactsUnchanged: 0,
        contactsConflicts: 0,
        contactsDeactivated: 0,
        contactsReactivated: 0,
        contactDeactivationSkipped: false,
        conflicts: []
    };

    const blocked = new Set();

    function canonical(value) {
        if (!value) return null;

        return JSON.stringify(
            Object.fromEntries(
                Object.entries(value).sort(
                    ([a], [b]) => a.localeCompare(b)
                )
            )
        );
    }

    for (const customer of data.customers) {
        const old = existing.get(
            customer.customer_number
        );

        if (!old) {
            stats.customersNew++;
        } else if (
            old.source !== "easytec" ||
            old.external_id !== customer.customer_number
        ) {
            stats.customersConflicts++;

            blocked.add(customer.customer_number);

            stats.conflicts.push({
                number: customer.customer_number,
                company: customer.company_name,
                reason: "Kundennummer bereits lokal vorhanden"
            });

        } else {
            stats.customersExisting++;

            if (
                canonical(old.easytec_data) ===
                canonical(customer)
            ) {
                stats.customersUnchanged++;
            } else {
                stats.customersChanged++;
            }
        }
    }

    for (const contact of data.contacts) {
        if (blocked.has(contact.customer_number)) {
            stats.contactsConflicts++;
            continue;
        }

        const customer = existing.get(
            contact.customer_number
        );

        const old = customer
            ? existingContacts.get(
                JSON.stringify([
                    String(customer.id),
                    contact.external_id
                ])
            )
            : null;

        if (!old) {
            stats.contactsNew++;
        } else if (old.source !== "easytec") {
            stats.contactsConflicts++;
        } else if (
            canonical(old.easytec_data) ===
            canonical(contact)
        ) {
            stats.contactsUnchanged++;
        } else {
            stats.contactsChanged++;
        }
    }

    const seen = new Set(data.contacts.map(c => JSON.stringify([c.customer_number,c.external_id])));
    const eligible = new Map(data.customers.filter(c => !blocked.has(c.customer_number)).map(c => [String(existing.get(c.customer_number)?.id),c.customer_number]));
    const missing = [];
    for (const row of contacts.rows) {
        if (row.source !== 'easytec' || !eligible.has(String(row.customer_id))) continue;
        const present = seen.has(JSON.stringify([eligible.get(String(row.customer_id)),row.external_id]));
        if (!present && !row.easytec_inactive_at) missing.push([String(row.customer_id),row.external_id]);
        if (present && row.easytec_inactive_at) stats.contactsReactivated++;
    }
    // Fail closed on empty or unusually reduced snapshots. Missing customers are never deactivated here.
    const activeCount = contacts.rows.filter(c => c.source === 'easytec' && !c.easytec_inactive_at).length;
    stats.contactDeactivationSkipped = !data.contacts.length || missing.length > Math.max(1,Math.floor(activeCount * 0.05));
    stats.contactsDeactivated = stats.contactDeactivationSkipped ? 0 : missing.length;
    return { stats, blocked, missing: stats.contactDeactivationSkipped ? [] : missing };
}

export async function previewEasyTec() {
    const data = await readEasyTec();

    validate(data);

    const plan = await createPlan(pool, data);

    return plan.stats;
}

export async function syncEasyTec(userId, automatic = false) {
    if (running) {
        throw new Error(
            "Synchronisierung läuft bereits"
        );
    }

    running = true;

    let db;
    let logId;

    try {
        db = await pool.connect();

        const lock = await db.query('SELECT pg_try_advisory_lock(812028) AS locked');
        if (!lock.rows[0].locked) throw new Error('Synchronisierung läuft bereits');
        if (automatic) {
            const due = await db.query('SELECT 1 FROM easytec_schedule WHERE id=1 AND enabled AND next_run <= now()');
            if (!due.rowCount) return null;
        }
        const log = await db.query(`
            INSERT INTO easytec_sync_log (
                user_id, status
            )
            VALUES ($1, 'running')
            RETURNING id
        `, [userId]);

        logId = log.rows[0].id;

        // EasyTec wird ausschliesslich gelesen.
        const data = await readEasyTec();

        validate(data);

        // Ab hier ausschliesslich PostgreSQL.
        await db.query("BEGIN");

        await db.query(`
            SELECT pg_advisory_xact_lock(812027)
        `);

        const plan = await createPlan(db, data);
        const ids = new Map();

        for (const customer of data.customers) {
            if (
                plan.blocked.has(
                    customer.customer_number
                )
            ) {
                continue;
            }

            const result = await db.query(`
                INSERT INTO customers (
                    customer_number,
                    external_id,
                    company_name,
                    street,
                    zip_code,
                    city,
                    country,
                    phone,
                    email,
                    website,
                    source,
                    easytec_person_id,
                    easytec_data,
                    easytec_synced_at
                )
                VALUES (
                    $1,$1,$2,$3,$4,$5,$6,
                    $7,$8,$9,'easytec',$10,$11,NOW()
                )
                ON CONFLICT (customer_number)
                DO UPDATE SET
                    company_name = EXCLUDED.company_name,
                    street = EXCLUDED.street,
                    zip_code = EXCLUDED.zip_code,
                    city = EXCLUDED.city,
                    country = EXCLUDED.country,
                    phone = EXCLUDED.phone,
                    email = EXCLUDED.email,
                    website = EXCLUDED.website,
                    easytec_person_id =
                        EXCLUDED.easytec_person_id,
                    easytec_data = EXCLUDED.easytec_data,
                    easytec_synced_at = NOW(),
                    updated_at = CASE
                        WHEN customers.easytec_data
                            IS DISTINCT FROM EXCLUDED.easytec_data
                        THEN NOW()
                        ELSE customers.updated_at
                    END
                WHERE customers.source = 'easytec'
                AND customers.external_id =
                    EXCLUDED.external_id
                RETURNING id
            `, [
                customer.customer_number,
                customer.company_name,
                customer.street,
                customer.zip_code,
                customer.city,
                customer.country,
                customer.phone,
                customer.email,
                customer.website,
                customer.person_id,
                JSON.stringify(customer)
            ]);

            if (result.rowCount) {
                ids.set(
                    customer.customer_number,
                    result.rows[0].id
                );
            }
        }

        for (const contact of data.contacts) {
            const customerId = ids.get(
                contact.customer_number
            );

            if (!customerId) continue;

            await db.query(`
                INSERT INTO contacts (
                    customer_id,
                    external_id,
                    display_name,
                    position,
                    phone,
                    mobile,
                    email,
                    source,
                    easytec_person_id,
                    easytec_data,
                    easytec_synced_at
                )
                VALUES (
                    $1,$2,$3,$4,$5,$6,$7,
                    'easytec',$8,$9,NOW()
                )
                ON CONFLICT (
                    customer_id, external_id
                )
                DO UPDATE SET
                    display_name = EXCLUDED.display_name,
                    position = EXCLUDED.position,
                    phone = EXCLUDED.phone,
                    mobile = EXCLUDED.mobile,
                    email = EXCLUDED.email,
                    easytec_person_id =
                        EXCLUDED.easytec_person_id,
                    easytec_data = EXCLUDED.easytec_data,
                    easytec_synced_at = NOW(),
                    easytec_inactive_at = NULL,
                    updated_at = CASE
                        WHEN contacts.easytec_inactive_at IS NOT NULL OR contacts.easytec_data
                            IS DISTINCT FROM EXCLUDED.easytec_data
                        THEN NOW()
                        ELSE contacts.updated_at
                    END
                WHERE contacts.source = 'easytec'
            `, [
                customerId,
                contact.external_id,
                displayName(contact),
                contact.position,
                contact.phone,
                contact.mobile,
                contact.email,
                contact.contact_person_id,
                JSON.stringify(contact)
            ]);
        }

        const removed = await db.query(`UPDATE contacts c SET easytec_inactive_at=now(), updated_at=now()
            FROM jsonb_to_recordset($1::jsonb) AS m(customer_id bigint, external_id text)
            WHERE c.customer_id=m.customer_id AND c.external_id=m.external_id AND c.source='easytec' AND c.easytec_inactive_at IS NULL`,
            [JSON.stringify(plan.missing.map(([customer_id,external_id])=>({customer_id,external_id})))]);
        plan.stats.contactsDeactivated=removed.rowCount;
        await db.query(`
            UPDATE easytec_sync_log
            SET
                status = 'success',
                finished_at = NOW(),
                statistics = $2
            WHERE id = $1
        `, [
            logId,
            JSON.stringify(plan.stats)
        ]);

        await db.query("COMMIT");

        return plan.stats;

    } catch (error) {
        if (db) {
            await db.query("ROLLBACK").catch(() => {});

            if (logId) {
                await db.query(`
                    UPDATE easytec_sync_log
                    SET
                        status = 'error',
                        finished_at = NOW(),
                        error_message = $2
                    WHERE id = $1
                `, [
                    logId,
                    String(error.message).slice(0, 1000)
                ]).catch(() => {});
            }
        }

        throw error;

    } finally {
        if (db) {
            try {
                if (logId) await db.query("UPDATE easytec_schedule SET next_run=CASE WHEN enabled THEN now()+interval_minutes*interval '1 minute' ELSE NULL END WHERE id=1");
                await db.query('SELECT pg_advisory_unlock(812028)');
                db.release();
            } catch (e) { db.release(e); console.error('EasyTec scheduler:', e.message); }
        }
        running = false;
    }
}

export async function getEasyTecStatus() {
    const counts = await pool.query(`
        SELECT
            (
                SELECT COUNT(*)::int
                FROM customers
                WHERE source = 'easytec'
            ) AS customers,
            (
                SELECT COUNT(*)::int
                FROM contacts
                WHERE source = 'easytec'
            ) AS contacts
    `);

    const logs = await pool.query(`
        SELECT *
        FROM easytec_sync_log
        ORDER BY id DESC
        LIMIT 30
    `);

    return {
        running,
        automatic: (await pool.query("SELECT enabled FROM easytec_schedule WHERE id=1")).rows[0].enabled,
        ...counts.rows[0],
        logs: logs.rows
    };
}
