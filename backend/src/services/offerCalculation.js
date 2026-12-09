import pool from '../database/pool.js';
import sql from 'mssql';
export const defaults={dot:'revision',dash:'review',slash:'review',underscore:'review',nachtrag:'addition',letters:'separate',version:'review',material:'separate',helper:'review',other:'review'};
export const modes=['revision','addition','separate','exclude','review'];
export async function configuration(){const r=await pool.query('SELECT rules, overrides, revision FROM offer_calculation WHERE id=1');return {...r.rows[0],rules:{...defaults,...r.rows[0].rules}};}
export async function offerSource(request,scope){
 const config=await configuration();
 request.input('offerRules',sql.NVarChar(sql.MAX),JSON.stringify(config.rules));
 request.input('offerOverrides',sql.NVarChar(sql.MAX),JSON.stringify(config.overrides));
 // All fragments supplied by callers are fixed SQL, never user input.
 return `(SELECT *, CASE WHEN category='exclude' THEN 0 WHEN category NOT IN ('revision','base') THEN 1 WHEN commissionedCount>0 THEN CASE WHEN aufstatusdatum IS NOT NULL THEN 1 ELSE 0 END ELSE CASE WHEN versionRank=1 THEN 1 ELSE 0 END END relevant
 FROM (SELECT *, COUNT(*) OVER(PARTITION BY adrenr,groupKey) familyCount, SUM(CASE WHEN aufstatusdatum IS NOT NULL THEN 1 ELSE 0 END) OVER(PARTITION BY adrenr,groupKey) commissionedCount, ROW_NUMBER() OVER(PARTITION BY adrenr,groupKey ORDER BY revision DESC,projektnummer DESC,erfdatum DESC) versionRank
 FROM (SELECT *, CASE WHEN category IN ('base','revision') THEN 'B:'+baseNumber ELSE 'S:'+nummer END groupKey FROM (
 SELECT a.*, CASE WHEN suffix='' THEN 'base' ELSE COALESCE(o.mode,JSON_VALUE(@offerRules,'$.'+ruleKey),'review') END category,
 COALESCE(TRY_CONVERT(int,CASE WHEN ruleKey='version' THEN REPLACE(REPLACE(suffix,'_',''),'V','') ELSE SUBSTRING(suffix,2,100) END),0) revision
 FROM (SELECT b.*, CASE WHEN suffix='' THEN 'base'
 WHEN suffix LIKE '.%' AND SUBSTRING(suffix,2,100) NOT LIKE '%[^0-9]%' AND TRY_CONVERT(int,SUBSTRING(suffix,2,100))>0 THEN 'dot'
 WHEN LEFT(suffix,1) IN ('-','/','_') AND SUBSTRING(suffix,2,100) NOT LIKE '%[^0-9]%' AND TRY_CONVERT(int,SUBSTRING(suffix,2,100))>0 THEN CASE LEFT(suffix,1) WHEN '-' THEN 'dash' WHEN '/' THEN 'slash' ELSE 'underscore' END
 WHEN LEFT(REPLACE(REPLACE(REPLACE(REPLACE(suffix,'-',''),'/',''),'_',''),' ',''),1)='N' AND TRY_CONVERT(int,SUBSTRING(REPLACE(REPLACE(REPLACE(REPLACE(suffix,'-',''),'/',''),'_',''),' ',''),2,100))>0 THEN 'nachtrag'
 WHEN suffix IN ('_MAT','-MAT') THEN 'material' WHEN suffix IN ('TEST','-TEST','SAVE','DUMMY','VORLAGE','_VORLAGE','-LV','-GAEB','_GAEB') THEN 'helper'
 WHEN (suffix LIKE 'V%' OR suffix LIKE '[_]V%') AND TRY_CONVERT(int,REPLACE(REPLACE(suffix,'_',''),'V',''))>0 THEN 'version'
 WHEN LEN(suffix)=1 AND suffix LIKE '[A-Z]' THEN 'letters' ELSE 'other' END ruleKey
 FROM (SELECT CONID,CID,CGID,adrenr,projektnummer,projekt,erfdatum,abgabedatum,vorlagedatum,erfkz,wert,VerantwortlichId,statusid,aufstatusdatum,LTRIM(RTRIM(projektnummer)) nummer,
 CASE WHEN LEN(LTRIM(RTRIM(projektnummer)))>=9 AND LEFT(LTRIM(RTRIM(projektnummer)),9) NOT LIKE '%[^0-9]%' THEN LEFT(LTRIM(RTRIM(projektnummer)),9) ELSE LTRIM(RTRIM(projektnummer)) END baseNumber,
 CASE WHEN LEN(LTRIM(RTRIM(projektnummer)))>=9 AND LEFT(LTRIM(RTRIM(projektnummer)),9) NOT LIKE '%[^0-9]%' THEN UPPER(SUBSTRING(LTRIM(RTRIM(projektnummer)),10,100)) ELSE '' END suffix FROM dbo.ETAngProjekt WHERE ${scope}) b) a
 LEFT JOIN OPENJSON(@offerOverrides) WITH (customer nvarchar(50),base nvarchar(100),[rule] nvarchar(30),mode nvarchar(20)) o ON o.customer=LTRIM(RTRIM(a.adrenr)) AND o.base=a.baseNumber AND o.[rule]=a.ruleKey
 ) classified) grouped) ranked) versions`;
}
