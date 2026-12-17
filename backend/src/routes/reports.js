import {invoiceType, invoiceAmount} from '../services/invoiceRevenue.js';
import {offerSource} from '../services/offerCalculation.js';
import {Router} from 'express';
import pool from '../database/pool.js';
import {openEasyTec} from '../database/easytec.js';
import {requireRole} from '../middleware/auth.js';
import sql from 'mssql';
const router=Router();
router.use(requireRole('admin','sales','gf'));
const scope="CONID='~' AND CID='3' AND CGID='~'";
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const prior=s=>{const [y,m,d]=s.split('-').map(Number);return `${y-1}-${String(m).padStart(2,'0')}-${String(Math.min(d,new Date(Date.UTC(y-1,m,0)).getUTCDate())).padStart(2,'0')}`;};
let running=false;
router.get('/',async(req,res)=>{
 res.set('Cache-Control','no-store');
 const {from,to,customerId=''}=req.query;
 if(!validDate(from)||!validDate(to)||from<'1901-01-01'||to>'2100-12-31'||from>to||to>=`${Number(from.slice(0,4))+20}${from.slice(4)}`)return res.status(400).json({error:'Ungültiger Zeitraum (maximal 20 Jahre).'});
 if(typeof customerId!=='string'||customerId&&!/^[1-9]\d{0,17}$/.test(customerId))return res.status(400).json({error:'Ungültige Kundenauswahl.'});
 if(running)return res.status(429).json({error:'Eine Auswertung läuft bereits. Bitte erneut versuchen.'});
 running=true;let connection;
 try{
 const customer=customerId?(await pool.query('SELECT customer_number,source FROM customers WHERE id=$1',[customerId])).rows[0]:null;
 if(customerId&&!customer)return res.status(404).json({error:'Kunde nicht gefunden'});
 const args=[from,to,customerId||null];
 const range=col=>`${col} >= ($1::date::timestamp AT TIME ZONE 'Europe/Berlin') AND ${col} < (($2::date+1)::timestamp AT TIME ZONE 'Europe/Berlin')`;
 const [pipeline,closed,activities,tasks]=await Promise.all([
 pool.query(`SELECT stage,COUNT(*)::int AS count,COALESCE(SUM(estimated_value),0) AS amount,COALESCE(SUM(estimated_value*probability/100.0),0) AS forecast FROM opportunities WHERE stage NOT IN ('won','lost') AND ($3::bigint IS NULL OR customer_id=$3) AND expected_close_date BETWEEN $1::date AND $2::date GROUP BY stage`,args),
 pool.query(`SELECT stage,COUNT(*)::int AS count,COALESCE(SUM(estimated_value),0) AS amount FROM opportunities WHERE stage IN ('won','lost') AND ($3::bigint IS NULL OR customer_id=$3) AND ${range('closed_at')} GROUP BY stage`,args),
 pool.query(`SELECT activity_type AS type,COUNT(*)::int AS count FROM activities WHERE ($3::bigint IS NULL OR customer_id=$3) AND ${range('activity_date')} GROUP BY activity_type`,args),
 pool.query(`SELECT status,COUNT(*)::int AS count,COUNT(*) FILTER(WHERE status IN ('open','in_progress') AND due_date<now())::int AS overdue FROM tasks WHERE ($3::bigint IS NULL OR customer_id=$3) AND ($4::boolean OR assigned_user_id=$5 OR created_by=$5) AND ${range('due_date')} GROUP BY status`,[...args,req.user.role==='admin',req.user.id])]);
 let erp=null,erpError='';
 if(!customer||customer.source==='easytec')try{
 connection=await openEasyTec();
 const r=connection.request().input('from',sql.VarChar(10),from).input('to',sql.VarChar(10),to).input('pf',sql.VarChar(10),prior(from)).input('pt',sql.VarChar(10),prior(to)).input('customer',sql.VarChar(50),customer?.customer_number??null);
 const filter=(col,date)=>`${scope} AND (@customer IS NULL OR ${col}=@customer) AND ${date}>=CONVERT(date,@from) AND ${date}<DATEADD(day,1,CONVERT(date,@to))`;
 const invoice=filter('kundennr','belegdatum')+' AND '+invoiceType;
 const offerTable=await offerSource(r,scope+" AND (@customer IS NULL OR adrenr=@customer)");
 const result=await r.query(`
 SELECT YEAR(belegdatum) AS year,MONTH(belegdatum) AS month,SUM(${invoiceAmount}) AS amount, 'current' AS period FROM dbo.ETOffenePosten WHERE ${invoice} GROUP BY YEAR(belegdatum),MONTH(belegdatum)
 UNION ALL SELECT YEAR(belegdatum),MONTH(belegdatum),SUM(${invoiceAmount}),'prior' FROM dbo.ETOffenePosten WHERE ${scope} AND ${invoiceType} AND (@customer IS NULL OR kundennr=@customer) AND belegdatum>=CONVERT(date,@pf) AND belegdatum<DATEADD(day,1,CONVERT(date,@pt)) GROUP BY YEAR(belegdatum),MONTH(belegdatum);
 SELECT TOP (50) LTRIM(RTRIM(kundennr)) AS number,SUM(${invoiceAmount}) AS amount FROM dbo.ETOffenePosten WHERE ${invoice} AND NULLIF(LTRIM(RTRIM(kundennr)),'') IS NOT NULL GROUP BY LTRIM(RTRIM(kundennr)) ORDER BY SUM(${invoiceAmount}) DESC,number;
 SELECT COUNT(*) AS count,SUM(wert) AS amount FROM ${offerTable} WHERE relevant=1 AND ${filter('adrenr','erfdatum')};
 SELECT COUNT(*) AS count,SUM(wert) AS amount FROM dbo.ETAufProjekt WHERE ${filter('adrenr','erfdatum')} AND StornoDatum IS NULL;
 SELECT belegart AS type,COUNT(DISTINCT beleg) AS count FROM dbo.ETkdienst_kopf WHERE ${filter('kunde','belegdatum')} AND (beleg_geloescht IS NULL OR beleg_geloescht=0) AND NULLIF(LTRIM(RTRIM(beleg)),'') IS NOT NULL GROUP BY belegart;
 SELECT YEAR(erfdatum) AS year,MONTH(erfdatum) AS month,COUNT(*) AS count,SUM(wert) AS amount FROM ${offerTable} WHERE relevant=1 AND ${filter('adrenr','erfdatum')} GROUP BY YEAR(erfdatum),MONTH(erfdatum);
 SELECT YEAR(erfdatum) AS year,MONTH(erfdatum) AS month,COUNT(*) AS count,SUM(wert) AS amount FROM dbo.ETAufProjekt WHERE ${filter('adrenr','erfdatum')} AND StornoDatum IS NULL GROUP BY YEAR(erfdatum),MONTH(erfdatum);
 SELECT COUNT(*) AS count,SUM(wert) AS amount FROM dbo.ETAufProjekt WHERE ${filter('adrenr','erfdatum')} AND StornoDatum IS NOT NULL;
 SELECT YEAR(belegdatum) AS year,MONTH(belegdatum) AS month,COUNT(DISTINCT beleg) AS count FROM dbo.ETkdienst_kopf WHERE ${filter('kunde','belegdatum')} AND (beleg_geloescht IS NULL OR beleg_geloescht=0) AND NULLIF(LTRIM(RTRIM(beleg)),'') IS NOT NULL GROUP BY YEAR(belegdatum),MONTH(belegdatum);`);
 const [months,top,offers,orders,service,offerMonths,orderMonths,cancelled,serviceMonths]=result.recordsets;
 const names=(await pool.query("SELECT id,customer_number,company_name FROM customers WHERE source='easytec' AND customer_number=ANY($1::text[])",[top.map(t=>String(t.number).trim())])).rows;
 erp={months,top:top.map(t=>({...t,customer:names.find(n=>n.customer_number===String(t.number).trim())||null})),offers:offers[0],orders:orders[0],service,offerMonths,orderMonths,cancelled:cancelled[0],serviceMonths};
 }catch(e){console.error('Reports ERP:',e.message);erpError='EasyTec-Auswertung nicht verfügbar.';}
 else erpError='Kein EasyTec-Kunde.';
 res.json({from,to,priorFrom:prior(from),priorTo:prior(to),customerId,updatedAt:new Date().toISOString(),erp,erpError,pipeline:pipeline.rows,closed:closed.rows,activities:activities.rows,tasks:tasks.rows,taskScope:req.user.role==='admin'?'Alle':'Eigene und selbst erstellte'});
 }finally{if(connection)await connection.close().catch(()=>{});running=false;}
});
export default router;
