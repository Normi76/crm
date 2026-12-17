import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
import {validGraphId,validEasyId,validPurgeBatch} from '../services/contactLifecycle.js';
const router=Router(),admin=requireRole('admin');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{publicStatus:status});};
const wrap=fn=>async(req,res,next)=>{try{res.set('Cache-Control','no-store');await fn(req,res);}catch(e){if(e.publicStatus)return res.status(e.publicStatus).json({error:e.message});if(['55P03','40P01','40001','23503'].includes(e.code))return res.status(409).json({error:'Kontakt oder Zuordnung wird gerade geändert. Bitte neu laden.'});next(e);}};
async function tx(fn){const db=await pool.connect();try{await db.query('BEGIN');await db.query("SET LOCAL lock_timeout='5s'");const out=await fn(db);await db.query('COMMIT');return out;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function lock(db,n){if(!(await db.query('SELECT pg_try_advisory_xact_lock($1) AS ok',[n])).rows[0].ok)fail('Synchronisation oder Kontaktbearbeitung läuft. Bitte erneut versuchen.',409);}
async function outlookEnabled(db){if(!(await db.query("SELECT enabled FROM crm_modules WHERE module_key='outlook_contacts' FOR SHARE")).rows[0]?.enabled)fail('Outlook-Kontaktmodul ist deaktiviert.',403);}
async function outlookLocks(db){await lock(db,31470029);await lock(db,31480029);await lock(db,315401);await outlookEnabled(db);}
async function archived(db,id){const r=(await db.query(`SELECT inactive_at FROM outlook_contacts_inactive a WHERE graph_id=$1 AND NOT EXISTS(SELECT 1 FROM outlook_contacts_cache c WHERE c.graph_id=a.graph_id) FOR UPDATE`,[id])).rows[0];if(!r)fail('Kontakt ist nicht mehr inaktiv. Bitte neu laden.',409);return r;}
async function log(db,req,id,action,details){await db.query("INSERT INTO contact_management_history(graph_id,actor_id,action,status,details) VALUES($1,$2,$3,'success',$4)",[id,req.user.id,action,JSON.stringify(details)]);}
router.get('/inactive',wrap(async(req,res)=>{
 const source=req.query.source||'outlook',q=String(req.query.q||'').trim().slice(0,200),page=Number(req.query.page||1);
 if(!['outlook','easytec'].includes(source)||!Number.isSafeInteger(page)||page<1||page>10000)fail('Ungültiger Filter.');
 if(source==='outlook'&&!(await pool.query("SELECT enabled FROM crm_modules WHERE module_key='outlook_contacts'")).rows[0]?.enabled)fail('Outlook-Kontaktmodul ist deaktiviert.',403);
 const sql=source==='outlook'?`SELECT c.graph_id AS id,c.display_name AS name,c.company AS company,c.inactive_at,COALESCE(c.crm_position,c.data->>'jobTitle') AS position FROM outlook_contacts_all c WHERE c.inactive_at IS NOT NULL AND strpos(lower(concat_ws(' ',c.display_name,c.company,c.data::text)),lower($1))>0`:`SELECT c.id::text AS id,COALESCE(c.display_name,concat_ws(' ',c.first_name,c.last_name)) AS name,k.company_name AS company,c.easytec_inactive_at AS inactive_at,COALESCE(c.crm_position,c.position) AS position FROM contacts c JOIN customers k ON k.id=c.customer_id WHERE c.source='easytec' AND c.easytec_inactive_at IS NOT NULL AND strpos(lower(concat_ws(' ',c.display_name,c.first_name,c.last_name,k.company_name,c.email,c.phone,c.mobile)),lower($1))>0`;
 const {rows}=await pool.query(`SELECT * FROM (${sql}) x ORDER BY lower(name),id LIMIT 51 OFFSET $2`,[q,(page-1)*50]);
 res.json({items:rows.slice(0,50),more:rows.length>50});
}));
router.post('/purge',admin,wrap(async(req,res)=>{
 const {source,ids,confirm}=req.body||{};if(confirm!=='DELETE_INACTIVE'||!validPurgeBatch(source,ids))fail('Nur 1 bis 25 inaktive Kontakte mit ausdrücklicher Bestätigung löschen.');
 await tx(async db=>{
  if(source==='outlook'){
   await outlookLocks(db);
   for(const id of [...ids].sort())await archived(db,id);
   for(const id of [...ids].sort()){
    const result=(await db.query('SELECT public.khcrm_purge_inactive_outlook($1,$2) AS ok',[id,req.user.id])).rows[0];
    if(!result.ok)fail('Kontakt ist nicht mehr inaktiv. Bitte neu laden.',409);
   }
  }else{
   await lock(db,812028);await lock(db,812027);
   for(const id of [...ids].sort()){
    const result=(await db.query('SELECT public.khcrm_purge_inactive_easytec($1,$2) AS ok',[id,req.user.id])).rows[0];
    if(!result.ok)fail('EasyTec-Kontakt ist nicht mehr inaktiv. Bitte neu laden.',409);
   }
  }
 });res.json({ok:true,deleted:ids.length});
}));
router.post('/unlink',wrap(async(req,res)=>{
 const {graph_id,kind,key}=req.body||{};
 if(!validGraphId(graph_id)||!['customer','supplier','prospect'].includes(kind)||typeof key!=='string'||!key||key.length>255||key.includes('\0')||kind==='customer'&&!validEasyId(key))fail('Ungültige Zuordnung.');
 if(!(kind==='supplier'?['admin','gf','purchase']:kind==='prospect'?['admin','sales','gf']:['admin','sales','gf','service']).includes(req.user.role))fail('Keine ausreichende Berechtigung.',403);
 await tx(async db=>{await outlookLocks(db);await archived(db,graph_id);
  if(kind==='supplier'&&!(await db.query("SELECT enabled FROM crm_modules WHERE module_key='suppliers' FOR SHARE")).rows[0]?.enabled)fail('Lieferantenmodul deaktiviert.',403);
  let count=0;
  if(kind==='prospect')count=(await db.query('DELETE FROM prospect_contact_links WHERE graph_id=$1 AND prospect_number=$2',[graph_id,key])).rowCount;
  else count=(await db.query('DELETE FROM contact_partner_links WHERE graph_id=$1 AND kind=$2 AND partner_key=$3',[graph_id,kind,key])).rowCount;
  if(kind==='customer')count+=(await db.query(`UPDATE outlook_customer_matches SET customer_id=NULL,state='rejected',score=0,reasons='[]',duplicate_ids='[]',revision=revision+1,updated_by=$3,updated_at=now() WHERE graph_id=$1 AND customer_id=$2`,[graph_id,key,req.user.id])).rowCount;
  if(!count)fail('Zuordnung bereits entfernt. Bitte neu laden.',409);
  await log(db,req,graph_id,'inactive_unlink',{kind,key});
 });res.json({ok:true});
}));
export default router;
