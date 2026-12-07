import { openEasyTec } from "../database/easytec.js";

const CUSTOMER_QUERY = `
SELECT
    LTRIM(RTRIM(r.Id)) AS customer_number,
    LTRIM(RTRIM(r.PersonId)) AS person_id,
    LTRIM(RTRIM(p.Name1)) AS company_name,
    LTRIM(RTRIM(p.Name2)) AS company_name2,
    LTRIM(RTRIM(p.Name3)) AS company_name3,
    LTRIM(RTRIM(p.ShortName)) AS short_name,
    LTRIM(RTRIM(p.MatchCode)) AS match_code,

    LTRIM(RTRIM(CONCAT(
        a.Street, ' ', a.StreetNo
    ))) AS street,

    LTRIM(RTRIM(a.PostCode)) AS zip_code,
    LTRIM(RTRIM(a.City)) AS city,
    LTRIM(RTRIM(a.Country)) AS country,

    NULLIF(LTRIM(RTRIM(CONCAT(
        c.TelCountryCode, ' ',
        c.TelAreaCode, ' ',
        c.TelNumber
    ))), '') AS phone,

    c.TelConnection AS phone_extension,

    NULLIF(LTRIM(RTRIM(CONCAT(
        c.FaxCountryCode, ' ',
        c.FaxAreaCode, ' ',
        c.FaxNumber
    ))), '') AS fax,

    c.Mobil AS mobile,
    c.eMail AS email,
    c.HomePage AS website,
    c.eMailFaktura AS invoice_email,
    c.eMailMahnung AS reminder_email

FROM dbo.BaRole r

INNER JOIN dbo.BaPerson p
    ON r.PersonId = p.PersonId

LEFT JOIN dbo.BaAddress a
    ON r.AddressId = a.AddressId

LEFT JOIN dbo.BaCommInfo c
    ON r.CommInfoId = c.CommInfoId

WHERE r.RoleId = '300' AND NULLIF(LTRIM(RTRIM(r.Id)), '') IS NOT NULL AND NULLIF(LTRIM(RTRIM(p.Name1)), '') IS NOT NULL

ORDER BY r.Id
`;

const CONTACT_QUERY = `
SELECT
    LTRIM(RTRIM(k.Id)) AS customer_number,
    LTRIM(RTRIM(f.Name1)) AS company_name,
    LTRIM(RTRIM(r.Id)) AS external_id,
    LTRIM(RTRIM(r.PersonId)) AS company_person_id,
    LTRIM(RTRIM(r.ToPersonId)) AS contact_person_id,
    r.RoleId AS role_id,

    CASE r.RoleId
        WHEN '100' THEN 'Geschäftsführer'
        WHEN '110' THEN 'Technischer Ansprechpartner'
        WHEN '120' THEN 'Kaufmännischer Ansprechpartner'
        WHEN '130' THEN 'Abteilungsleiter'
        ELSE 'Ansprechpartner'
    END AS position,

    p.Name1 AS name1,
    p.Name2 AS name2,
    p.Name3 AS name3,

    NULLIF(LTRIM(RTRIM(CONCAT(
        c.TelCountryCode, ' ',
        c.TelAreaCode, ' ',
        c.TelNumber
    ))), '') AS phone,

    c.TelConnection AS phone_extension,
    c.Mobil AS mobile,
    c.eMail AS email

FROM dbo.BaRole k

INNER JOIN dbo.BaPerson f
    ON k.PersonId = f.PersonId

INNER JOIN dbo.BaRole r
    ON r.PersonId = k.PersonId

INNER JOIN dbo.BaPerson p
    ON r.ToPersonId = p.PersonId

LEFT JOIN dbo.BaCommInfo c
    ON r.CommInfoId = c.CommInfoId

WHERE k.RoleId = '300' AND NULLIF(LTRIM(RTRIM(k.Id)), '') IS NOT NULL AND NULLIF(LTRIM(RTRIM(f.Name1)), '') IS NOT NULL
AND r.RoleId IN ('100','110','120','130')

ORDER BY k.Id, r.Id
`;

function cleanRows(rows) {
    return rows.map(row =>
        Object.fromEntries(
            Object.entries(row).map(([key, value]) => [
                key,
                typeof value === "string"
                    ? value.trim() || null
                    : value
            ])
        )
    );
}

export async function testEasyTec() {
    const connection = await openEasyTec();

    try {
        const result = await connection.request().query(`
            SELECT
                DB_NAME() AS database_name,
                @@SERVERNAME AS server_name,
                COUNT(*) AS customer_count
            FROM dbo.BaRole
            WHERE RoleId = '300'
        `);

        return result.recordset[0];

    } finally {
        await connection.close();
    }
}

export async function readEasyTec() {
    const connection = await openEasyTec();

    try {
        const customers =
            await connection.request().query(CUSTOMER_QUERY);

        const contacts =
            await connection.request().query(CONTACT_QUERY);

        return {
            customers: cleanRows(customers.recordset),
            contacts: cleanRows(contacts.recordset)
        };

    } finally {
        await connection.close();
    }
}
