import { Router } from 'express';
import pool from '../database/pool.js';
import { requireRole } from '../middleware/auth.js';
const router=Router();
const write=requireRole('admin','sales','gf','service');
const statuses=['open','in_progress','completed','cancelled'];
const priorities=['low','normal','high','urgent'];
const validId=x=>/^[1-9]\d{0,17}$/.test(String(x));
const bad=(res,error)=>res.status(400).json({error});
const select=`SELECT t.*, COALESCE(c.company_name,m.data->>'company_name') AS customer,m.campaign_id, u.display_name AS assignee, b.display_name AS creator FROM tasks t LEFT JOIN campaign_members m ON m.id=t.campaign_member_id LEFT JOIN customers c ON c.id=t.customer_id LEFT JOIN users u ON u.id=t.assigned_user_id LEFT JOIN users b ON b.id=t.created_by`;
router.get('/assignees',write,async(req,res)=>res.json((await pool.query('SELECT id,display_name FROM users WHERE active=true ORDER BY display_name')).rows));
router.get('/',async(req,res)=>{
 const {customerId='',scope='mine',status='',priority='',search=''}=req.query;
 if(customerId&&!validId(customerId)||status&&!statuses.includes(status)||priority&&!priorities.includes(priority)||typeof search!=='string') return bad(res,'Ungültiger Filter');
 const all=req.user.role==='admin'&&scope==='all';
 const args=[req.user.id,all,customerId||null,status,priority,search.slice(0,200)];
 const result=await pool.query(select+` WHERE ($2::boolean OR t.assigned_user_id=$1 OR t.created_by=$1 OR ($3::bigint IS NOT NULL AND EXISTS (SELECT 1 FROM customer_team m WHERE m.customer_id=t.customer_id AND m.user_id=$1))) AND ($3::bigint IS NULL OR t.customer_id=$3) AND ($4='' OR t.status=$4) AND ($5='' OR t.priority=$5) AND ($6='' OR concat_ws(' ',t.title,t.description,c.company_name,m.data->>'company_name',u.display_name) ILIKE '%'||$6||'%') ORDER BY CASE WHEN t.status IN ('open','in_progress') THEN 0 ELSE 1 END,t.due_date NULLS LAST,t.id DESC`,args);
 res.json(result.rows);
});
function parse(body){
 const {title,description='',customer_id=null,assigned_user_id,due_date=null,priority='normal',status='open'}=body||{};
 if(typeof title!=='string'||!title.trim()||title.length>255||typeof description!=='string'||description.length>10000||customer_id!==null&&!validId(customer_id)||!validId(assigned_user_id)||!priorities.includes(priority)||!statuses.includes(status)||due_date!==null&&(typeof due_date!=='string'||!Number.isFinite(Date.parse(due_date)))) return null;
 return [title.trim(),description,customer_id,assigned_user_id,due_date,priority,status];
}
async function save(req,res,update){
 const v=parse(req.body); if(!v||update&&!validId(req.params.id)) return bad(res,'Ungültige Aufgabendaten');
 const client=await pool.connect();
 try{
 await client.query('BEGIN');
 if(update){const old=(await client.query('SELECT * FROM tasks WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0]; if(!old||!(req.user.role==='admin'||String(old.assigned_user_id)===String(req.user.id)||String(old.created_by)===String(req.user.id))){await client.query('ROLLBACK');return res.status(404).json({error:'Aufgabe nicht gefunden'});} if(old.campaign_member_id&&(String(old.customer_id)!==String(v[2])||v[6]==='completed'&&old.status!=='completed'||old.status==='completed'&&v[6]!=='completed')){await client.query('ROLLBACK');return bad(res,'Kampagnenbezug unveränderlich; Abschluss bitte dokumentieren');} if(old.offer_number&&(String(old.customer_id)!==String(v[2])||v[6]==='completed'&&old.status!=='completed')){await client.query('ROLLBACK');return bad(res,'Angebotsaufgabe bitte dokumentiert abschließen');} if(old.source_visit_id&&String(old.customer_id)!==String(v[2])){await client.query('ROLLBACK');return bad(res,'Kunde einer Besuchsfolgeaufgabe kann nicht geändert werden');} if(!req.body.updated_at||new Date(old.updated_at).toISOString()!==req.body.updated_at){await client.query('ROLLBACK');return res.status(409).json({error:'Aufgabe wurde geändert. Bitte neu laden.'});}}
 if(!(await client.query('SELECT id FROM users WHERE id=$1 AND active=true FOR SHARE',[v[3]])).rowCount){await client.query('ROLLBACK');return bad(res,'Verantwortlicher ist nicht aktiv');}
 if(v[2]&&!(await client.query('SELECT id FROM customers WHERE id=$1',[v[2]])).rowCount){await client.query('ROLLBACK');return bad(res,'Kunde nicht gefunden');}
 const result=update?await client.query(`UPDATE tasks SET title=$1,description=$2,customer_id=$3,assigned_user_id=$4,due_date=$5,priority=$6,status=$7,completed_at=CASE WHEN $7::varchar='completed' THEN COALESCE(completed_at,now()) ELSE NULL END,updated_at=now() WHERE id=$8 RETURNING *`,[...v,req.params.id]):await client.query(`INSERT INTO tasks(title,description,customer_id,assigned_user_id,due_date,priority,status,created_by,completed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7::varchar='completed' THEN now() ELSE NULL END) RETURNING *`,[...v,req.user.id]);
 await client.query('COMMIT');res.status(update?200:201).json(result.rows[0]);
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
router.post('/visit-followup',write,async(req,res)=>{
 const body=req.body||{},v=parse(body),visit=body.visit_id,key=body.request_id;
 if(!v||!validId(visit)||!v[2]||typeof key!=='string'||!/^[0-9a-f-]{36}$/i.test(key)||!['admin','sales','gf'].includes(req.user.role))return bad(res,'Ungültige Folgeaufgabe');
 const db=await pool.connect();try{await db.query('BEGIN');
 const abort=async(error)=>{await db.query('ROLLBACK');return bad(res,error)};
 if(!(await db.query('SELECT id FROM customer_visits WHERE id=$1 AND customer_id=$2 FOR SHARE',[visit,v[2]])).rowCount)return await abort('Besuch nicht gefunden');
 if(!(await db.query('SELECT id FROM users WHERE id=$1 AND active FOR SHARE',[v[3]])).rowCount)return await abort('Verantwortlicher nicht aktiv');
 const r=await db.query(`INSERT INTO tasks(title,description,customer_id,assigned_user_id,due_date,priority,status,created_by,source_visit_id,visit_request_id) VALUES($1,$2,$3,$4,$5,$6,'open',$7,$8,$9) ON CONFLICT (created_by,visit_request_id) DO NOTHING RETURNING *`,[...v.slice(0,6),req.user.id,visit,key]);
 const task=r.rows[0]||(await db.query('SELECT * FROM tasks WHERE created_by=$1 AND visit_request_id=$2 AND source_visit_id=$3',[req.user.id,key,visit])).rows[0];
 if(!task)return await abort('Anfrage-ID bereits verwendet');await db.query('COMMIT');res.status(r.rowCount?201:200).json(task);
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
});
router.post('/',write,(req,res)=>save(req,res,false));
router.patch('/:id',write,(req,res)=>save(req,res,true));
router.delete('/:id',requireRole('admin'),async(req,res)=>{if(!validId(req.params.id))return bad(res,'Ungültige ID');const r=await pool.query('DELETE FROM tasks WHERE id=$1 RETURNING id',[req.params.id]);if(!r.rowCount)return res.status(404).json({error:'Aufgabe nicht gefunden'});res.sendStatus(204);});
router.post('/:id/complete',write,async(req,res)=>{
 const id=req.params.id,b=req.body||{},types=['phone','email','meeting','offer','service','other'];
 if(!validId(id)||typeof b.updated_at!=='string'||!types.includes(b.type)||typeof b.result!=='string'||b.result.length>10000||!b.result.trim()||typeof b.followTitle!=='string'||b.followTitle.length>255||(b.followTitle.trim()&&(!b.followDue||!Number.isFinite(Date.parse(b.followDue)))))return bad(res,'Ungültige Abschlussdaten');
 const db=await pool.connect();try{await db.query('BEGIN');
 const abort=async(code,error)=>{await db.query('ROLLBACK');return res.status(code).json({error});};
 const t=(await db.query('SELECT * FROM tasks WHERE id=$1 FOR UPDATE',[id])).rows[0];
 if(!t||!(req.user.role==='admin'||String(t.assigned_user_id)===String(req.user.id)||String(t.created_by)===String(req.user.id)))return await abort(404,'Aufgabe nicht gefunden');
 if((!t.customer_id&&!t.campaign_member_id)||!['open','in_progress'].includes(t.status)||new Date(t.updated_at).toISOString()!==b.updated_at)return await abort(409,'Aufgabe nicht mehr offen oder geändert. Bitte neu laden.');
 if((await db.query('SELECT id FROM activities WHERE source_task_id=$1',[id])).rowCount)return await abort(409,'Aufgabe bereits dokumentiert.');
 let follow=null;if(b.followTitle.trim())follow=(await db.query("INSERT INTO tasks(customer_id,assigned_user_id,created_by,title,description,due_date,priority,status,campaign_member_id,offer_number) VALUES($1,$2,$2,$3,'',$4,'normal','open',$5,$6) RETURNING id",[t.customer_id,req.user.id,b.followTitle.trim(),b.followDue,t.campaign_member_id,t.offer_number])).rows[0].id;
 if(t.customer_id)await db.query('INSERT INTO activities(customer_id,activity_type,subject,description,activity_date,user_id,followup_task_id,source_task_id) VALUES($1,$2,$3,$4,now(),$5,$6,$7)',[t.customer_id,b.type,t.title,b.result.trim(),req.user.id,follow,id]);
 if(t.offer_number)await db.query('INSERT INTO offer_followup_history(offer_number,actor,data) VALUES($1,$2,$3)',[t.offer_number,req.user.id,JSON.stringify({kind:"task_completed",notes:t.title+": "+b.result.trim(),followup_task_id:follow})]); if(t.campaign_member_id){await db.query('INSERT INTO campaign_history(member_id,actor,kind,body) VALUES($1,$2,$3,$4)',[t.campaign_member_id,req.user.id,b.type,t.title+': '+b.result.trim()]);if(follow)await db.query('INSERT INTO campaign_history(member_id,actor,kind,body) VALUES($1,$2,$3,$4)',[t.campaign_member_id,req.user.id,'task_created',b.followTitle.trim()]);} await db.query("UPDATE tasks SET status='completed',completed_at=now(),updated_at=now() WHERE id=$1",[id]);await db.query('COMMIT');res.json({ok:true});
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
});
export default router;
