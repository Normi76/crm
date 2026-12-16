import {openEasyTec} from '../database/easytec.js';
// Aggregate exactly once per source key/month/order type. Never join to master data here.
const QUERY=`SELECT COALESCE(LTRIM(RTRIM(CID)),'') AS cid,
 COALESCE(LTRIM(RTRIM(CGID)),'') AS cgid,
 COALESCE(LTRIM(RTRIM(LIEFERANTID)),'') AS purchasing_id,
 COALESCE(LTRIM(RTRIM(LFBESTARTID)),'') AS order_type,
 PERIODE AS period, CONVERT(varchar(60),SUM(CAST(ANZBEST AS bigint))) AS orders,
 CONVERT(varchar(80),SUM(BESTWERTLW)) AS volume,
 COUNT_BIG(*) AS source_rows, SUM(CASE WHEN ANZBEST IS NULL OR BESTWERTLW IS NULL THEN CAST(1 AS bigint) ELSE 0 END) AS missing
 FROM dbo.CdmLiefBestStat
 GROUP BY COALESCE(LTRIM(RTRIM(CID)),''),COALESCE(LTRIM(RTRIM(CGID)),''),COALESCE(LTRIM(RTRIM(LIEFERANTID)),''),COALESCE(LTRIM(RTRIM(LFBESTARTID)),''),PERIODE`;
export async function readSupplierStatistics(){const db=await openEasyTec();try{return validateStatistics((await db.request().query(QUERY)).recordset)}finally{await db.close()}}
export function validateStatistics(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('Leerer Statistikbestand.');
 const keys=new Set();for(const r of rows){
  const period=Number(r.period);if(!Number.isInteger(period)||period<190001||period>999912||period%100<1||period%100>12)throw Error('Ungültige Statistikperiode.');
  if(![r.cid,r.cgid,r.purchasing_id,r.order_type].every(v=>typeof v==='string'))throw Error('Ungültiger Statistikschlüssel.');
  const key=JSON.stringify([r.cid,r.cgid,r.purchasing_id,r.order_type,period]);if(keys.has(key))throw Error('Doppelter Statistikschlüssel.');keys.add(key);
  if(r.orders!==null&&!/^-?\d+$/.test(String(r.orders))||r.volume!==null&&!/^-?\d+(\.\d+)?$/.test(String(r.volume)))throw Error('Ungültiger Statistikwert.');
 }
 return rows;
}
