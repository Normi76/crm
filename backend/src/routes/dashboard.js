import {invoiceType, invoiceAmount} from '../services/invoiceRevenue.js';
import {offerSource} from '../services/offerCalculation.js';
import { Router } from 'express';
import pool from '../database/pool.js';
import { openEasyTec } from '../database/easytec.js';
import { requireRole } from '../middleware/auth.js';
import sql from 'mssql';
const router=Router();
let cache=null, running=null;
const management=u=>['admin','gf'].includes(u.role);
const commercial=u=>['admin','sales','gf'].includes(u.role);
const scope="CONID='~' AND CID='3' AND CGID='~'";
async function readERP(){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const year=Number(today.slice(0,4));
 const start=`${year}-01-01`, prior=`${year-1}-01-01`;
 const lastDay=new Date(Date.UTC(year-1,Number(today.slice(5,7)),0)).getUTCDate();
 const priorToday=`${year-1}-${today.slice(5,7)}-${String(Math.min(lastDay,Number(today.slice(8,10)))).padStart(2,'0')}`;
 const c=await openEasyTec();
 try {
 const request=c.request().input('start',sql.VarChar(10),start).input('prior',sql.VarChar(10),prior).input('today',sql.VarChar(10),today).input('priorToday',sql.VarChar(10),priorToday);
 const offerTable=await offerSource(request,scope); const r=await request.query(`
 SELECT YEAR(belegdatum) AS year, MONTH(belegdatum) AS month, SUM(${invoiceAmount}) AS amount FROM dbo.ETOffenePosten WHERE ${scope} AND ${invoiceType} AND belegdatum>=CONVERT(date,@prior) AND belegdatum<DATEADD(day,1,CONVERT(date,@today)) GROUP BY YEAR(belegdatum),MONTH(belegdatum);
 SELECT SUM(CASE WHEN belegdatum>=CONVERT(date,@start) THEN ${invoiceAmount} ELSE 0 END) AS currentAmount, SUM(CASE WHEN belegdatum<DATEADD(day,1,CONVERT(date,@priorToday)) THEN ${invoiceAmount} ELSE 0 END) AS priorAmount FROM dbo.ETOffenePosten WHERE ${scope} AND ${invoiceType} AND belegdatum>=CONVERT(date,@prior) AND belegdatum<DATEADD(day,1,CONVERT(date,@today));
 SELECT TOP (10) kundennr AS number,SUM(${invoiceAmount}) AS amount FROM dbo.ETOffenePosten WHERE ${scope} AND ${invoiceType} AND belegdatum>=CONVERT(date,@start) AND belegdatum<DATEADD(day,1,CONVERT(date,@today)) AND NULLIF(LTRIM(RTRIM(kundennr)),'') IS NOT NULL GROUP BY kundennr ORDER BY SUM(${invoiceAmount}) DESC,kundennr;
 SELECT SUM(wert) AS amount,COUNT(*) AS count FROM ${offerTable} WHERE relevant=1 AND erfdatum>=CONVERT(date,@start) AND erfdatum<DATEADD(day,1,CONVERT(date,@today));
 SELECT SUM(wert) AS amount,COUNT(*) AS count FROM dbo.ETAufProjekt WHERE ${scope} AND erfdatum>=CONVERT(date,@start) AND erfdatum<DATEADD(day,1,CONVERT(date,@today)) AND StornoDatum IS NULL;
 `);
 const [months, totals, top, offers, orders]=r.recordsets;
 const numbers=top.map(x=>String(x.number).trim());
 const names=(await pool.query("SELECT id,customer_number,company_name FROM customers WHERE source='easytec' AND customer_number=ANY($1::text[])",[numbers])).rows;
 return {year,asOf:today,updatedAt:new Date().toISOString(),months,totals:totals[0],top:top.map(x=>({...x,number:String(x.number).trim(),customer:names.find(n=>n.customer_number===String(x.number).trim())||null})),offers:offers[0],orders:orders[0]};
 } finally {await c.close().catch(()=>{});}
}
router.post('/erp',requireRole('admin','gf'),async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(!running) running=readERP().then(v=>{cache=v;return v;}).finally(()=>{running=null;});
 try{res.json(await running);}catch(e){console.error('Dashboard ERP:',e.message);res.status(503).json({error:'EasyTec-Aktualisierung fehlgeschlagen. Vorheriger Datenstand bleibt erhalten.'});}
});
router.get('/',async(req,res)=>{
 const activityScope=req.query.activityScope??'all';if(!['mine','team','favorites','all'].includes(activityScope))return res.status(400).json({error:'Ungültiger Aktivitätenfilter'});
 res.set('Cache-Control','no-store');
 const [stats,activities,tasks,pipeline]=await Promise.all([
 pool.query(`SELECT (SELECT COUNT(*) FROM customers)::int AS customers,(SELECT COUNT(*) FROM contacts)::int AS contacts,(SELECT COUNT(*) FROM notes)::int AS notes,COUNT(*) FILTER(WHERE status IN ('open','in_progress'))::int AS "openTasks",COUNT(*) FILTER(WHERE status IN ('open','in_progress') AND due_date<now())::int AS "overdueTasks",COUNT(*) FILTER(WHERE status IN ('open','in_progress') AND (due_date AT TIME ZONE 'Europe/Berlin')::date=(now() AT TIME ZONE 'Europe/Berlin')::date)::int AS "todayTasks" FROM tasks WHERE assigned_user_id=$1`,[req.user.id]),
 pool.query(`SELECT * FROM (SELECT 'note-'||n.id AS id,'Gesprächsnotiz erstellt' AS title,c.company_name AS customer,c.id AS customer_id,n.created_at AS date,n.user_id FROM notes n JOIN customers c ON c.id=n.customer_id UNION ALL SELECT 'activity-'||a.id,a.subject,c.company_name,c.id,a.activity_date,a.user_id FROM activities a JOIN customers c ON c.id=a.customer_id) h WHERE ($1='all' OR $1='mine' AND h.user_id=$2 OR $1='team' AND EXISTS(SELECT 1 FROM customer_team m WHERE m.customer_id=h.customer_id AND m.user_id=$2) OR $1='favorites' AND EXISTS(SELECT 1 FROM customer_favorites f WHERE f.customer_id=h.customer_id AND f.user_id=$2)) ORDER BY date DESC NULLS LAST,id DESC LIMIT 10`,[activityScope,req.user.id]),
 pool.query(`SELECT t.id,t.title,t.due_date,t.priority,c.company_name AS customer FROM tasks t LEFT JOIN customers c ON c.id=t.customer_id WHERE t.assigned_user_id=$1 AND t.status IN ('open','in_progress') ORDER BY t.due_date NULLS LAST,t.id DESC LIMIT 10`,[req.user.id]),
 commercial(req.user)?pool.query(`SELECT COUNT(*) FILTER(WHERE stage NOT IN ('won','lost'))::int AS count,COALESCE(SUM(estimated_value) FILTER(WHERE stage NOT IN ('won','lost')),0) AS amount,COALESCE(SUM(estimated_value*probability/100.0) FILTER(WHERE stage NOT IN ('won','lost')),0) AS forecast,COUNT(*) FILTER(WHERE stage='won')::int AS won,COALESCE(SUM(estimated_value) FILTER(WHERE stage='won'),0) AS "wonAmount" FROM opportunities`):Promise.resolve(null)
 ]);
 res.json({stats:stats.rows[0],activities:activities.rows,tasks:tasks.rows,pipeline:pipeline?.rows[0]??null,erp:management(req.user)?cache:null,system:req.user.role==='admin'?{database:'Verbunden',erpCachedAt:cache?.updatedAt??null}:null});
});
export default router;
