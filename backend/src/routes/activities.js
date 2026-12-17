import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
const router=Router();
const write=requireRole('admin','sales','gf','service');
const types=['phone','email','visit','meeting','offer','service','other'];
const valid=x=>/^[1-9]\d{0,17}$/.test(String(x));
const bad=(res,error)=>res.status(400).json({error});
router.get('/authors',async(req,res)=>res.json((await pool.query("SELECT id,display_name FROM users WHERE active OR EXISTS(SELECT 1 FROM activities a WHERE a.user_id=users.id) ORDER BY display_name")).rows));
router.get('/',async(req,res)=>{
 const {customerId='',type='',search='',page='1',scope='all',days='all',author='',customerSearch='',exportMode=''}=req.query;
 if(!['','all','page'].includes(exportMode)||customerId&&!valid(customerId)||type&&!types.includes(type)||typeof search!=='string'||typeof customerSearch!=='string'||!/^\d{1,4}$/.test(String(page))||Number(page)<1||!['mine','team','favorites','all'].includes(scope)||!['all','1','7','30','90'].includes(days)||author&&!valid(author))return bad(res,'Ungültiger Filter');
 const r=await pool.query(`SELECT a.*,c.company_name AS customer,c.customer_number AS customer_number,u.display_name AS author,COALESCE(NULLIF(ct.display_name,''),NULLIF(concat_ws(' ',ct.first_name,ct.last_name),''),a.contact_name_snapshot) AS contact FROM activities a JOIN customers c ON c.id=a.customer_id LEFT JOIN users u ON u.id=a.user_id LEFT JOIN contacts ct ON ct.id=a.contact_id WHERE ($1::bigint IS NULL OR a.customer_id=$1) AND ($2='' OR a.activity_type=$2) AND ($3='' OR concat_ws(' ',a.subject,a.description,c.company_name,u.display_name) ILIKE '%'||$3||'%') AND ($5='all' OR $5='mine' AND a.user_id=$6 OR $5='team' AND EXISTS(SELECT 1 FROM customer_team m WHERE m.customer_id=a.customer_id AND m.user_id=$6) OR $5='favorites' AND EXISTS(SELECT 1 FROM customer_favorites f WHERE f.customer_id=a.customer_id AND f.user_id=$6)) AND ($7::int IS NULL OR a.activity_date >= ((now() AT TIME ZONE 'Europe/Berlin')::date-($7::int-1))::timestamp AT TIME ZONE 'Europe/Berlin' AND a.activity_date < ((now() AT TIME ZONE 'Europe/Berlin')::date+1)::timestamp AT TIME ZONE 'Europe/Berlin') AND ($8::bigint IS NULL OR a.user_id=$8) AND ($9='' OR concat_ws(' ',c.company_name,c.customer_number) ILIKE '%'||$9||'%') ORDER BY a.activity_date DESC NULLS LAST,a.id DESC LIMIT ${exportMode==='all'?10001:51} OFFSET $4`,[customerId||null,type,search.slice(0,200),exportMode==='all'?0:(Number(page)-1)*50,scope,req.user.id,days==='all'?null:Number(days),author||null,customerSearch.slice(0,200)]);
 res.set('Cache-Control','no-store');
 if(exportMode==='all'){if(r.rows.length>10000)return res.status(413).json({error:'Mehr als 10.000 Aktivitäten. Bitte Zeitraum oder Filter einschränken.'});return res.json({items:r.rows,more:false});}
 res.json({items:r.rows.slice(0,50),more:r.rows.length>50});
});
async function save(req,res){
 const id=req.params.id; const b=req.body||{};
 if(id&&!valid(id)||!valid(b.customer_id)||b.contact_id!=null&&!valid(b.contact_id)||!types.includes(b.activity_type)||typeof b.subject!=='string'||!b.subject.trim()||b.subject.length>255||typeof b.description!=='string'||b.description.length>10000||typeof b.activity_date!=='string'||!Number.isFinite(Date.parse(b.activity_date))||b.followup!=null&&(id||typeof b.followup!=='string'||!Number.isFinite(Date.parse(b.followup))))return bad(res,'Ungültige Aktivitätsdaten');
 const db=await pool.connect();
 try{
 await db.query('BEGIN');
 const abort=async(code,error)=>{await db.query('ROLLBACK');return res.status(code).json({error});};
 let old=null;
 if(id){old=(await db.query('SELECT * FROM activities WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!old||req.user.role!=='admin'&&String(old.user_id)!==String(req.user.id))return await abort(404,'Aktivität nicht gefunden');if(String(old.customer_id)!==String(b.customer_id))return await abort(400,'Kunde kann nicht geändert werden');}
 if(!(await db.query('SELECT id FROM customers WHERE id=$1',[b.customer_id])).rowCount)return await abort(400,'Kunde nicht gefunden');
 if(b.contact_id!=null&&!(await db.query('SELECT id FROM contacts WHERE id=$1 AND customer_id=$2 AND (easytec_inactive_at IS NULL OR id=$3::bigint) FOR SHARE',[b.contact_id,b.customer_id,old?.contact_id??null])).rowCount)return await abort(400,'Ansprechpartner gehört nicht zum Kunden');
 const v=[b.customer_id,b.contact_id??null,b.activity_type,b.subject.trim(),b.description,b.activity_date];
 let task=null;
 if(b.followup){task=(await db.query(`INSERT INTO tasks(customer_id,assigned_user_id,created_by,title,description,due_date,priority,status) VALUES($1,$2,$2,$3,$4,$5,'normal','open') RETURNING id`,[b.customer_id,req.user.id,('Wiedervorlage: '+b.subject.trim()).slice(0,255),b.description,b.followup])).rows[0].id;}
 const r=id?await db.query('UPDATE activities SET customer_id=$1,contact_id=$2,contact_name_snapshot=CASE WHEN $2::bigint IS NULL THEN contact_name_snapshot ELSE NULL END,activity_type=$3,subject=$4,description=$5,activity_date=$6,updated_at=now() WHERE id=$7 RETURNING *',[...v,id]):await db.query('INSERT INTO activities(customer_id,contact_id,activity_type,subject,description,activity_date,user_id,followup_task_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[...v,req.user.id,task]);
 await db.query('COMMIT');res.status(id?200:201).json(r.rows[0]);
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
router.post('/',write,save);router.patch('/:id',write,save);
router.delete('/:id',requireRole('admin'),async(req,res)=>{if(!valid(req.params.id))return bad(res,'Ungültige ID');const r=await pool.query('DELETE FROM activities WHERE id=$1 RETURNING id',[req.params.id]);if(!r.rowCount)return res.status(404).json({error:'Aktivität nicht gefunden'});res.sendStatus(204);});
export default router;
