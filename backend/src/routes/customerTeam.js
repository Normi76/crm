import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
const router=Router(), write=requireRole('admin','sales','gf','service');
const valid=x=>/^[1-9]\d{0,17}$/.test(String(x));
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next()});
router.get('/users',async(req,res)=>res.json((await pool.query("SELECT id,display_name,role FROM users WHERE active AND role IN ('admin','sales','gf','service') ORDER BY display_name")).rows));
router.get('/mine',async(req,res)=>res.json((await pool.query('SELECT c.id,c.company_name AS name,c.customer_number AS number,m.kind FROM customer_team m JOIN customers c ON c.id=m.customer_id WHERE m.user_id=$1 ORDER BY c.company_name',[req.user.id])).rows));
router.get('/:id',async(req,res)=>{
 if(!valid(req.params.id))return res.sendStatus(400);
 const r=await pool.query(`SELECT c.id,COALESCE(v.version,0) AS version,COALESCE((SELECT json_agg(json_build_object('user_id',m.user_id::text,'kind',m.kind,'name',u.display_name,'active',u.active) ORDER BY m.kind,u.display_name) FROM customer_team m JOIN users u ON u.id=m.user_id WHERE m.customer_id=c.id),'[]'::json) AS members FROM customers c LEFT JOIN customer_team_version v ON v.customer_id=c.id WHERE c.id=$1`,[req.params.id]);
 if(!r.rowCount)return res.sendStatus(404);res.json(r.rows[0]);
});
router.put('/:id',write,async(req,res)=>{
 const {version,members}=req.body||{};const id=req.params.id;
 if(!valid(id)||!Number.isSafeInteger(version)||version<0||!Array.isArray(members)||members.length>100||members.some(m=>!m||!valid(m.user_id)||!['owner','member','deputy'].includes(m.kind))||new Set(members.map(m=>String(m.user_id))).size!==members.length||members.filter(m=>m.kind==='owner').length>1)return res.status(400).json({error:'Ungültiges Betreuungsteam'});
 const db=await pool.connect();try{await db.query('BEGIN');
 const abort=async(code,error)=>{await db.query('ROLLBACK');return res.status(code).json({error})};
 if(!(await db.query('SELECT id FROM customers WHERE id=$1 FOR UPDATE',[id])).rowCount)return await abort(404,'Kunde nicht gefunden');
 const v=(await db.query('SELECT version FROM customer_team_version WHERE customer_id=$1',[id])).rows[0]?.version??0;
 if(v!==version)return await abort(409,'Team wurde zwischenzeitlich geändert. Bitte neu laden.');
 const ids=members.map(m=>String(m.user_id));
 if((await db.query("SELECT id FROM users WHERE id=ANY($1::bigint[]) AND active AND role IN ('admin','sales','gf','service') FOR SHARE",[ids])).rowCount!==ids.length)return await abort(400,'Nur aktive Mitarbeiter mit Schreibrechten zuordnen.');
 const old=(await db.query('SELECT user_id,kind FROM customer_team WHERE customer_id=$1 ORDER BY user_id',[id])).rows;
 await db.query('DELETE FROM customer_team WHERE customer_id=$1',[id]);
 for(const m of members)await db.query('INSERT INTO customer_team(customer_id,user_id,kind) VALUES($1,$2,$3)',[id,m.user_id,m.kind]);
 await db.query('INSERT INTO customer_team_version(customer_id,version) VALUES($1,1) ON CONFLICT(customer_id) DO UPDATE SET version=customer_team_version.version+1',[id]);
 await db.query('INSERT INTO customer_team_history(customer_id,actor,old_members,new_members) VALUES($1,$2,$3,$4)',[id,req.user.id,JSON.stringify(old),JSON.stringify(members)]);
 await db.query('COMMIT');res.json({ok:true});
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
});
router.get('/:id/history',async(req,res)=>{if(!valid(req.params.id))return res.sendStatus(400);res.json((await pool.query('SELECT h.id,h.changed_at,h.old_members,h.new_members,u.display_name AS author FROM customer_team_history h LEFT JOIN users u ON u.id=h.actor WHERE h.customer_id=$1 ORDER BY h.id DESC LIMIT 50',[req.params.id])).rows)});
router.post('/:id/presence',async(req,res)=>{if(!valid(req.params.id))return res.sendStatus(400);await pool.query('INSERT INTO customer_team_presence(customer_id,user_id,seen_at) SELECT id,$2,now() FROM customers WHERE id=$1 ON CONFLICT(customer_id,user_id) DO UPDATE SET seen_at=now()',[req.params.id,req.user.id]);res.json((await pool.query("SELECT u.display_name FROM customer_team_presence p JOIN users u ON u.id=p.user_id WHERE p.customer_id=$1 AND p.user_id<>$2 AND u.active AND p.seen_at>now()-interval '90 seconds'",[req.params.id,req.user.id])).rows)});
export default router;
