import {openEasyTec} from "../database/easytec.js";
const BASE=`
SELECT
    LTRIM(RTRIM(r.Id)) AS supplier_number,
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

WHERE r.RoleId = '310' AND NULLIF(LTRIM(RTRIM(r.Id)), '') IS NOT NULL AND NULLIF(LTRIM(RTRIM(p.Name1)), '') IS NOT NULL

ORDER BY r.Id
`;
const CONTACTS=`
SELECT
    LTRIM(RTRIM(k.Id)) AS supplier_number,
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

WHERE k.RoleId = '310' AND NULLIF(LTRIM(RTRIM(k.Id)), '') IS NOT NULL AND NULLIF(LTRIM(RTRIM(f.Name1)), '') IS NOT NULL
AND r.RoleId IN ('100','110','120','130')

ORDER BY k.Id, r.Id
`;
const ADDRESSES=`SELECT LTRIM(RTRIM(k.Id)) AS supplier_number, r.RoleId AS role_id, r.Id AS external_id,
 p.Name1 AS name1,p.Name2 AS name2,p.Name3 AS name3,
 LTRIM(RTRIM(CONCAT(a.Street,' ',a.StreetNo))) AS street,a.PostCode AS zip_code,a.City AS city,a.Country AS country
 FROM dbo.BaRole k JOIN dbo.BaPerson f ON f.PersonId=k.PersonId
 JOIN dbo.BaRole r ON r.PersonId=k.PersonId JOIN dbo.BaPerson p ON p.PersonId=r.ToPersonId
 LEFT JOIN dbo.BaAddress a ON a.AddressId=r.AddressId
 WHERE k.RoleId='310' AND r.RoleId IN ('010','020','030','040') AND NULLIF(LTRIM(RTRIM(f.Name1)), '') IS NOT NULL`;
const PURCHASING=`SELECT CID AS cid, CGID AS cgid,LIEFERANTID AS purchasing_id, PERSONID AS person_id,
 BEZEICHNUNG AS description,ANSPRECHPARTNER AS contact_name,ETHDLNR AS dealer_number,GESPERRT AS blocked,
 LIEFERARTID AS delivery_type,zahlungsart AS payment_type,zahbnr AS payment_terms_id,VersandId AS shipping_id,
 NR_L_BESTELL AS last_order_number,DT_L_BESTELL AS last_order_date,BT_L_BESTELLEURO AS last_order_eur,
 INFO1 AS info1,INFO2 AS info2,INFO3 AS info3 FROM dbo.CdmLieferant`;
function clean(rows){return rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='string'?v.trim()||null:v])));}
export async function readSuppliers(){const db=await openEasyTec();try{
 const result={};for(const [key,query] of Object.entries({suppliers:BASE,contacts:CONTACTS,addresses:ADDRESSES,purchasing:PURCHASING}))result[key]=clean((await db.request().query(query)).recordset);
 return result;
}finally{await db.close();}}
