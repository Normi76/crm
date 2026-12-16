import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
import {requireModule} from '../middleware/requireModule.js';
import {graphClient} from '../services/outlookContactsGraph.js';
import {status,startSync,safeError} from '../services/outlookContactsSync.js';
import matchingRouter from './outlookCustomerMatching.js';
import qualificationRouter from './outlookQualification.js';
import managementRouter from './contactManagement.js';
const router=Router(),admin=requireRole('admin'),enabled=requireModule('outlook_contacts');
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.get('/status',admin,async(req,res)=>res.json(await status()));
router.put('/schedule',admin,async(req,res)=>{const {automatic,interval_minutes}=req.body||{};if(typeof automatic!=='boolean'||![15,30,60,120,240,720,1440].includes(interval_minutes))return res.status(400).json({error:'Ungültige Einstellungen.'});await pool.query("UPDATE outlook_contacts_schedule SET automatic=$1,interval_minutes=$2,next_run=CASE WHEN $1 THEN now()+$2::int*interval '1 minute' ELSE NULL END WHERE id=1",[automatic,interval_minutes]);res.json(await status());});
let testing=false;
router.post('/test',admin,async(req,res)=>{if(testing)return res.status(409).json({error:'Verbindungstest läuft.'});testing=true;try{res.json(await graphClient({signal:AbortSignal.timeout(60000)}).test());}catch(e){res.status(502).json({error:safeError(e)});}finally{testing=false;}});
router.post('/sync',admin,enabled,async(req,res)=>{const p=startSync('manual',req.user.id);if(!p)return res.status(409).json({error:'Synchronisation läuft bereits.'});p.then(r=>{if(r.skipped)console.warn('Outlook-Kontakte: Lauf übersprungen:',r.skipped);}).catch(e=>console.error('Outlook-Kontakte:',safeError(e)));res.status(202).json({ok:true});});
// CRM-only override; never send a write request to Microsoft Graph.
router.patch('/position',enabled,requireRole('admin','sales','gf','service'),async(req,res)=>{
 const {graph_id,position,expected}=req.body||{};
 const valid=v=>v===null||typeof v==='string'&&v.length<=255&&!v.includes('\u0000');
 if(typeof graph_id!=='string'||!graph_id.trim()||graph_id.length>2048||graph_id.includes('\u0000')||!valid(position)||!valid(expected))return res.status(400).json({error:'Ungültige Funktion oder Kontaktkennung.'});
 const r=await pool.query(`WITH changed AS (UPDATE outlook_contacts_cache SET crm_position=$1::text WHERE graph_id=$2 AND crm_position IS NOT DISTINCT FROM $3::text RETURNING graph_id,crm_position,data->>'jobTitle' AS outlook_position,COALESCE(crm_position,data->>'jobTitle') AS position), logged AS (INSERT INTO contact_management_history(graph_id,actor_id,action,status,details) SELECT graph_id,$4,'crm_position','success',jsonb_build_object('before',$3::text,'after',crm_position) FROM changed) SELECT crm_position,outlook_position,position FROM changed`,[position===null?null:position.trim(),graph_id,expected,req.user.id]);
 if(!r.rowCount)return res.status(409).json({error:'Kontakt fehlt oder wurde geändert. Bitte neu laden.'});
 res.json(r.rows[0]);
});
router.use('/management',managementRouter);
router.use('/matching',matchingRouter);
router.use('/qualification',qualificationRouter);
router.get('/contacts',enabled,async(req,res)=>{
 const q=typeof req.query.q==='string'?req.query.q.trim().slice(0,200):'',page=Number(req.query.page||1),filter=req.query.match||'all',minScore=Number(req.query.minScore||0),sort=req.query.sort||'name';
 if(![0,55,80,90,100].includes(minScore)||!['name','score'].includes(sort)||!Number.isSafeInteger(page)||page<1||page>10000||!['all','unassigned','suggested','confirmed','rejected','duplicate'].includes(filter))return res.status(400).json({error:'Ungültiger Filter.'});
 const from=`FROM outlook_contacts_cache c LEFT JOIN outlook_customer_matches m USING(graph_id) LEFT JOIN customers k ON k.id=m.customer_id LEFT JOIN outlook_contact_qualification q USING(graph_id) WHERE ($1='' OR strpos(lower(concat_ws(' ',c.display_name,c.company,c.folder,c.data::text,c.crm_position,k.company_name,k.customer_number)),lower($1))>0) AND ($3='all' OR $3='unassigned' AND (m.state IS NULL OR m.customer_id IS NULL AND m.state<>'rejected') OR $3='suggested' AND m.state='suggested' AND m.customer_id IS NOT NULL OR $3='confirmed' AND m.state='confirmed' AND m.customer_id IS NOT NULL OR $3='rejected' AND m.state='rejected' OR $3='duplicate' AND m.customer_id IS NOT NULL AND jsonb_array_length(m.duplicate_ids)>0) AND ($4=0 OR m.score>=$4 AND m.customer_id IS NOT NULL)`;
 const r=await pool.query(`SELECT (SELECT count(*)::int ${from}) AS total,COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT c.*,CASE WHEN m.customer_id IS NULL AND m.state<>'rejected' THEN NULL ELSE m.state END AS match_state,m.customer_id::text,k.company_name AS customer_name,k.customer_number,m.score,m.reasons,m.duplicate_ids,m.revision,COALESCE(q.category,'unreviewed') AS qualification_category ${from} ORDER BY ${sort==='score'?'COALESCE(m.score,0) DESC,':''} lower(COALESCE(NULLIF(c.display_name,''),c.company)),c.graph_id LIMIT 50 OFFSET $2) x),'[]'::jsonb) AS items`,[q,(page-1)*50,filter,minScore]);res.json(r.rows[0]);});
export default router;
