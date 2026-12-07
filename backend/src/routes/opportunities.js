import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
const router=Router();
router.use(requireRole('admin','sales','gf'));
const stages=['new','qualified','preparation','offered','negotiation','won','lost'];
const valid=x=>/^[1-9]\d{0,17}$/.test(String(x));
const bad=(res,error)=>res.status(400).json({error});
router.get('/users',async(req,res)=>res.json((await pool.query("SELECT id,display_name FROM users WHERE active AND role IN ('admin','sales','gf') ORDER BY display_name")).rows));
router.get('/',async(req,res)=>{
 const id=req.query.customerId||null;if(id&&!valid(id))return bad(res,'Ungültiger Kunde');
 res.json((await pool.query(`SELECT o.*,c.company_name AS customer,u.display_name AS assignee FROM opportunities o JOIN customers c ON c.id=o.customer_id LEFT JOIN users u ON u.id=o.assigned_user_id WHERE ($1::bigint IS NULL OR o.customer_id=$1) ORDER BY o.updated_at DESC,o.id DESC`,[id])).rows);
});
router.get('/:id/history',async(req,res)=>{if(!valid(req.params.id))return bad(res,'Ungültige ID');res.json((await pool.query('SELECT h.*,u.display_name AS author FROM opportunity_history h LEFT JOIN users u ON u.id=h.user_id WHERE opportunity_id=$1 ORDER BY h.id DESC',[req.params.id])).rows);});
async function save(req,res){
 const id=req.params.id||null,b=req.body||{};
 const {customer_id,assigned_user_id,title,description='',estimated_value,probability,stage,expected_close_date=null,easytec_offer_number='',lost_reason=''}=b;
 if(id&&!valid(id)||!valid(customer_id)||!valid(assigned_user_id)||typeof title!=='string'||!title.trim()||title.length>255||typeof description!=='string'||description.length>10000||!/^\d{1,13}(\.\d{1,2})?$/.test(String(estimated_value))||!Number.isInteger(probability)||probability<0||probability>100||!stages.includes(stage)||expected_close_date!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(expected_close_date)||!Number.isFinite(Date.parse(expected_close_date)))||typeof easytec_offer_number!=='string'||easytec_offer_number.length>100||typeof lost_reason!=='string'||lost_reason.length>2000||stage==='lost'&&!lost_reason.trim())return bad(res,'Ungültige Verkaufschance; bei Verlust Grund angeben.');
 const client=await pool.connect();try{
 await client.query('BEGIN');
 const old=id?(await client.query('SELECT * FROM opportunities WHERE id=$1 FOR UPDATE',[id])).rows[0]:null;
 if(id&&!old){await client.query('ROLLBACK');return res.status(404).json({error:'Verkaufschance nicht gefunden'});}
 if(!(await client.query('SELECT id FROM customers WHERE id=$1',[customer_id])).rowCount||!(await client.query("SELECT id FROM users WHERE id=$1 AND active AND role IN ('admin','sales','gf')",[assigned_user_id])).rowCount){await client.query('ROLLBACK');return bad(res,'Kunde oder Verantwortlicher ungültig');}
 if(id && String(old.revision)!==String(b.revision)){await client.query('ROLLBACK');return res.status(409).json({error:'Verkaufschance wurde geändert. Entwurf sichern, abbrechen und neu laden.'});}
 const v=[customer_id,assigned_user_id,title.trim(),description,estimated_value,stage==='won'?100:stage==='lost'?0:probability,stage,expected_close_date,easytec_offer_number.trim()||null,stage==='lost'?lost_reason.trim():null];
 const r=id?await client.query(`UPDATE opportunities SET customer_id=$1,assigned_user_id=$2,title=$3,description=$4,estimated_value=$5,probability=$6,stage=$7,expected_close_date=$8,easytec_offer_number=$9,lost_reason=$10,closed_at=CASE WHEN $7::varchar IN ('won','lost') THEN CASE WHEN stage=$7 THEN COALESCE(closed_at,now()) ELSE now() END ELSE NULL END,updated_at=now(),revision=revision+1 WHERE id=$11 RETURNING *`,[...v,id]):await client.query(`INSERT INTO opportunities(customer_id,assigned_user_id,title,description,estimated_value,probability,stage,expected_close_date,easytec_offer_number,lost_reason,created_by,closed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,CASE WHEN $7::varchar IN ('won','lost') THEN now() ELSE NULL END) RETURNING *`,[...v,req.user.id]);
 if(!old||old.stage!==stage)await client.query('INSERT INTO opportunity_history(opportunity_id,user_id,old_stage,new_stage) VALUES($1,$2,$3,$4)',[r.rows[0].id,req.user.id,old?.stage||null,stage]);
 await client.query('COMMIT');res.status(id?200:201).json(r.rows[0]);
 }catch(e){await client.query('ROLLBACK');if(e.code==='22008'||e.code==='22007')return bad(res,'Ungültiges Datum');throw e;}finally{client.release();}
}
router.post('/',save);router.patch('/:id',save);
export default router;
