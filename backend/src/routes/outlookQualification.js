import {Router} from 'express';
import {randomUUID} from 'node:crypto';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
import {requireModule} from '../middleware/requireModule.js';
import {matchingLock} from '../services/outlookMatchingRun.js';
import {findDuplicates} from '../services/outlookCustomerMatching.js';
import {categories,excluded,groupKey,groupRows,duplicateCandidates} from '../services/outlookQualification.js';
const router=Router(),write=requireRole('admin','sales','gf','service'),create=requireRole('admin','sales','gf');
router.use(requireModule('outlook_contacts'));
const id=v=>typeof v==='string'&&/^[1-9]\d{0,17}$/.test(v);
const key=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const bad=(message,status=400)=>Object.assign(new Error(message),{status});
const wrap=fn=>async(req,res,next)=>{try{await fn(req,res)}catch(e){if(e.status)return res.status(e.status).json({error:e.message});if(['40001','40P01','55P03','23505'].includes(e.code))return res.status(409).json({error:'Gleichzeitige Änderung oder Dublette. Bitte aktualisieren.'});next(e)}};
const select=`SELECT c.graph_id,c.display_name,c.company,c.data,c.folder,c.crm_position,COALESCE(q.category,'unreviewed') AS category,COALESCE(q.revision,0) AS qualification_revision,m.state AS match_state,m.customer_id::text,k.company_name AS customer_name,m.score,md5(jsonb_build_array(c.graph_id,c.display_name,c.company,c.folder,c.data,q.category,q.revision,m.revision,m.customer_id,m.state)::text) AS token FROM outlook_contacts_cache c LEFT JOIN outlook_contact_qualification q USING(graph_id) LEFT JOIN outlook_customer_matches m USING(graph_id) LEFT JOIN customers k ON k.id=m.customer_id`;
const open=`(m.state IS DISTINCT FROM 'confirmed' OR m.customer_id IS NULL)`;
const categoryFilter=(row,category)=>category==='all'||row.category===category;
const matches=(row,q)=>!q||[row.company,row.display_name,row.customer_name,row.crm_position,row.data?.jobTitle,...(row.data?.emailAddresses||[]).map(e=>e.address),row.data?.businessAddress?.city].join(' ').toLowerCase().includes(q);
router.get('/groups',wrap(async(req,res)=>{
 const category=req.query.category||'all',q=String(req.query.q||'').trim().toLowerCase().slice(0,200),page=Number(req.query.page||1),group=req.query.group;
 if(!['all',...categories].includes(category)||!Number.isSafeInteger(page)||page<1||page>10000||group!==undefined&&!key(group))throw bad('Ungültiger Filter.');
 const result=await pool.query(`${select} WHERE ${open} ORDER BY c.graph_id LIMIT 50001`);
 if(result.rows.length>50000)throw bad('Mehr als 50.000 offene Kontakte. Bitte Administrator kontaktieren.',413);
 const groups=groupRows(result.rows);const counts=Object.fromEntries(categories.map(c=>[c,0]));for(const row of result.rows)counts[row.category]++;
 if(group){const g=groups.find(g=>g.key===group);const rows=(g?.items||[]).filter(r=>categoryFilter(r,category));return res.json({items:rows.slice((page-1)*50,page*50),total:rows.length,name:g?.name||'',domains:g?.domains||[]});}
 const visible=groups.map(g=>({...g,items:g.items.filter(r=>categoryFilter(r,category))})).filter(g=>g.items.length&&g.items.some(r=>matches(r,q)));
 res.json({counts,total:visible.length,contacts:result.rows.length,groups:visible.slice((page-1)*30,page*30).map(g=>({key:g.key,name:g.name,domains:g.domains,count:g.items.length,categories:[...new Set(g.items.map(r=>r.category))]}))});
}));
function selection(body){const {group,items}=body||{};if(!key(group)||!Array.isArray(items)||!items.length||items.length>50||new Set(items.map(x=>x?.graph_id)).size!==items.length||items.some(x=>!x||typeof x.graph_id!=='string'||!x.graph_id||x.graph_id.length>2048||typeof x.token!=='string'||! /^[a-f0-9]{32}$/.test(x.token)))throw bad('Ungültige Auswahl (1 bis 50 Kontakte).');return {group,items};}
async function transaction(req,fn){const {group,items}=selection(req.body),db=await pool.connect();try{await db.query('BEGIN');await db.query("SET LOCAL lock_timeout='8s'");await db.query('SELECT pg_advisory_xact_lock($1)',[matchingLock]);if(!(await db.query("SELECT enabled FROM crm_modules WHERE module_key='outlook_contacts' FOR SHARE")).rows[0]?.enabled)throw bad('Modul deaktiviert.',403);
 const rows=(await db.query(`${select} WHERE c.graph_id=ANY($1::text[]) AND ${open} ORDER BY c.graph_id FOR SHARE OF c`,[items.map(x=>x.graph_id)])).rows;
 if(rows.length!==items.length||rows.some(r=>groupKey(r)!==group||r.token!==items.find(x=>x.graph_id===r.graph_id)?.token))throw bad('Kontakte oder Zuordnungen wurden geändert. Bitte neu laden.',409);
 const result=await fn(db,rows);await db.query('COMMIT');return result;
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
async function classify(db,rows,category,actor){for(const r of rows){await db.query(`INSERT INTO outlook_contact_qualification(graph_id,category,updated_by) VALUES($1,$2,$3) ON CONFLICT(graph_id) DO UPDATE SET category=excluded.category,updated_by=excluded.updated_by,updated_at=now(),revision=outlook_contact_qualification.revision+1`,[r.graph_id,category,actor]);if(excluded.includes(category))await db.query("UPDATE outlook_customer_matches SET customer_id=NULL,score=0,reasons='[]',duplicate_ids='[]',revision=revision+1,updated_at=now(),updated_by=$2 WHERE graph_id=$1 AND state='suggested'",[r.graph_id,actor]);}}
router.put('/classify',write,wrap(async(req,res)=>{const category=req.body?.category;if(!categories.includes(category))throw bad('Ungültige Kategorie.');res.json(await transaction(req,async(db,rows)=>{await classify(db,rows,category,req.user.id);return {updated:rows.length};}));}));
async function assign(db,rows,customer,actor){const people=(await db.query('SELECT id::text,customer_id::text,first_name,last_name,display_name,email,phone,mobile FROM contacts WHERE customer_id=$1 AND easytec_inactive_at IS NULL',[customer.id])).rows;await classify(db,rows,customer.status==='prospect'?'prospect':'customer',actor);for(const r of rows){await db.query(`INSERT INTO outlook_customer_matches(graph_id,customer_id,state,score,reasons,duplicate_ids,updated_by) VALUES($1,$2,'confirmed',0,$3,$4,$5) ON CONFLICT(graph_id) DO UPDATE SET customer_id=excluded.customer_id,state='confirmed',score=0,reasons=excluded.reasons,duplicate_ids=excluded.duplicate_ids,updated_at=now(),updated_by=excluded.updated_by,revision=outlook_customer_matches.revision+1`,[r.graph_id,customer.id,JSON.stringify(['Manuelle Sammelzuordnung']),JSON.stringify(findDuplicates(r,people)),actor]);}return {customer_id:String(customer.id),customer_number:customer.customer_number,updated:rows.length};}
router.post('/assign',write,wrap(async(req,res)=>{if(!id(req.body?.customer_id)||req.body.confirm!==true)throw bad('Kunde und Bestätigung erforderlich.');res.json(await transaction(req,async(db,rows)=>{const c=(await db.query('SELECT id::text,customer_number,status FROM customers WHERE id=$1 FOR SHARE',[req.body.customer_id])).rows[0];if(!c)throw bad('Kunde nicht gefunden.',404);return assign(db,rows,c,req.user.id);}));}));
const field=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||required&&!v.trim())throw bad('Ungültige Firmenstammdaten.');return v.trim();};
router.post('/prospect',create,wrap(async(req,res)=>{const b=req.body||{};if(b.confirm!==true)throw bad('Bestätigung erforderlich.');const name=field(b.name,255,true),street=field(b.street??'',255),zip=field(b.zip??'',20),city=field(b.city??'',100),country=field(b.country??'',100);res.status(201).json(await transaction(req,async(db,rows)=>{
 if(rows.some(r=>excluded.includes(r.category)))throw bad('Ausgeschlossene Kontakte zuerst neu klassifizieren.',409);
 // Serialize customer creation with ERP writes; timeout rather than blocking production indefinitely.
 await db.query('LOCK TABLE customers IN SHARE ROW EXCLUSIVE MODE');
 const customers=(await db.query("SELECT id::text,customer_number,company_name,city,email,website,phone,street,zip_code,easytec_data->>'company_name2' AS name2,easytec_data->>'company_name3' AS name3,easytec_data->>'match_code' AS match_code FROM customers")).rows;
 const people=(await db.query(`SELECT customer_id::text,email,phone,mobile FROM contacts WHERE easytec_inactive_at IS NULL UNION ALL SELECT m.customer_id::text,e.value->>'address',NULL,NULL FROM outlook_customer_matches m JOIN outlook_contacts_cache c USING(graph_id) CROSS JOIN LATERAL jsonb_array_elements(COALESCE(c.data->'emailAddresses','[]'::jsonb)) e(value) WHERE m.state='confirmed' AND m.customer_id IS NOT NULL`)).rows;
 const duplicates=duplicateCandidates(name,rows,customers,people);
 if(duplicates.length)throw bad('Möglicher Bestandskunde/Interessent: '+duplicates.slice(0,5).map(c=>c.company_name+' ('+c.customer_number+')').join('; ')+'. Bitte vorhandenen Kunden zuordnen oder Firma prüfen.',409);
 const number='INT-'+randomUUID();const c=(await db.query("INSERT INTO customers(customer_number,company_name,street,zip_code,city,country,status,source) VALUES($1,$2,$3,$4,$5,$6,'prospect','manual') RETURNING id::text,customer_number,status",[number,name,street||null,zip||null,city||null,country||null])).rows[0];return assign(db,rows,c,req.user.id);
 }));}));
export default router;
