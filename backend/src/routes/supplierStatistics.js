import {Router} from 'express';
import {randomUUID} from 'node:crypto';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
const router=Router();
// Four-digit legacy keys are ignored only in reporting, never deleted from source tables.
const activeKey="t.purchasing_id !~ '^[0-9]{4}$'";
const mapped=`FROM supplier_order_statistics t
 LEFT JOIN supplier_purchasing p ON p.cid=t.cid AND p.cgid=t.cgid AND p.purchasing_id=t.purchasing_id
 LEFT JOIN supplier_statistics_links m ON m.cid=t.cid AND m.cgid=t.cgid AND m.purchasing_id=t.purchasing_id
 LEFT JOIN LATERAL (
   SELECT min(a.supplier_number) AS supplier_number
   FROM suppliers a
   WHERE t.cid='~' AND t.cgid='~' AND p.person_id IS NOT NULL AND p.person_id<>''
     AND a.person_id=p.person_id AND NOT a.is_collective AND a.supplier_number !~ '^[0-9]{4}$'
     AND NOT EXISTS (SELECT 1 FROM suppliers conflict WHERE conflict.supplier_number=t.purchasing_id AND conflict.person_id<>p.person_id)
   HAVING count(*)=1
 ) person_match ON true
 LEFT JOIN suppliers s ON s.supplier_number=CASE
   WHEN m.supplier_number IS NOT NULL THEN m.supplier_number
   ELSE COALESCE(CASE WHEN p.supplier_number !~ '^[0-9]{4}$' THEN p.supplier_number END,person_match.supplier_number) END
   AND NOT s.is_collective AND s.supplier_number !~ '^[0-9]{4}$'
 LEFT JOIN supplier_group_members gm ON gm.cid=t.cid AND gm.cgid=t.cgid AND gm.purchasing_id=t.purchasing_id
 LEFT JOIN supplier_groups g ON g.id=gm.group_id`;
const cols=`t.cid,t.cgid,t.purchasing_id,t.order_type,t.period,t.orders,t.volume,t.missing,
 COALESCE(NULLIF(p.data->>'description',''),NULLIF(t.purchasing_id,''),'Ohne Kennung') AS description,
 s.supplier_number,s.company_name,p.person_id,g.id AS group_id,g.name AS group_name,
 CASE WHEN m.supplier_number IS NOT NULL AND s.supplier_number IS NULL THEN 'missing_target'
 WHEN m.supplier_number IS NOT NULL THEN 'manual' WHEN s.supplier_number IS NOT NULL AND s.supplier_number=p.supplier_number THEN 'exact'
 WHEN s.supplier_number IS NOT NULL THEN 'person_only' ELSE 'unmatched' END AS mapping`;
// A detail view includes each group member once, even if a direct link also exists.
// An explicit group member matching the supplier number anchors legacy ERP aliases.
// Manual conflicting links take precedence; no name-based guesses.
const detailScope=`EXISTS (SELECT 1 FROM suppliers target WHERE target.supplier_number=$1
 AND NOT target.is_collective AND target.supplier_number !~ '^[0-9]{4}$')
 AND (r.supplier_number=$1 OR r.group_id IN (
   SELECT a.group_id FROM mapped_rows a WHERE a.supplier_number=$1 AND a.group_id IS NOT NULL
   UNION
   SELECT anchor.group_id FROM supplier_group_members anchor
   LEFT JOIN supplier_statistics_links explicit_link ON explicit_link.cid=anchor.cid AND explicit_link.cgid=anchor.cgid AND explicit_link.purchasing_id=anchor.purchasing_id
   WHERE anchor.cid='~' AND anchor.cgid='~' AND anchor.purchasing_id=$1
     AND (explicit_link.supplier_number IS NULL OR explicit_link.supplier_number=$1)
 ))`;
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const valid=(s,max=100)=>typeof s==='string'&&s.length<=max&&!s.includes('\0');
router.get('/statistics',async(req,res)=>{
 const {year,number,group_id}=req.query;
 if(group_id!==undefined&&(!uuid(group_id)||number!==undefined))return res.status(400).json({error:"Ungültige Gruppe."});
 if(year!==undefined&&year!=='all'&&(!valid(year,4)||!/^\d{4}$/.test(year)||Number(year)<1900)||number!==undefined&&(!valid(number)||!number))return res.status(400).json({error:'Ungültiger Filter.'});
 const years=await pool.query(`SELECT DISTINCT t.period/100 AS year FROM supplier_order_statistics t WHERE ${activeKey} ORDER BY year DESC`);
 const y=year==='all'?null:year===undefined?years.rows[0]?.year:Number(year);
 const args=[],filters=[];
 const base=`SELECT ${cols} ${mapped} WHERE ${activeKey}`;
 if(group_id!==undefined){args.push(group_id);filters.push(`r.group_id=$${args.length}`)}
 if(number!==undefined){args.push(number);filters.push(detailScope)}
 if(year!=='all'&&((number===undefined&&group_id===undefined)||year!==undefined)){args.push(y??0);filters.push(`r.period/100=$${args.length}`)}
 const result=await pool.query(`WITH mapped_rows AS (${base}) SELECT r.* FROM mapped_rows r ${filters.length?'WHERE '+filters.join(' AND '):''} ORDER BY r.period,r.cid,r.cgid,r.purchasing_id,r.order_type`,args);
 const stamp=await pool.query("SELECT finished_at FROM supplier_sync_runs WHERE status='success' AND counts ? 'statistics' ORDER BY id DESC LIMIT 1");
 res.json({years:years.rows.map(r=>r.year),year:y,rows:result.rows,synced_at:stamp.rows[0]?.finished_at??null});
});
router.put('/statistics/link',requireRole('admin','purchase'),async(req,res)=>{
 const {cid,cgid,purchasing_id,supplier_number}=req.body||{};
 if(![cid,cgid,purchasing_id].every(v=>valid(v))||!purchasing_id||/^\d{4}$/.test(purchasing_id)||!(supplier_number===null||valid(supplier_number)&&supplier_number&&!/^\d{4}$/.test(supplier_number)))return res.status(400).json({error:'Ungültige Zuordnung.'});
 const db=await pool.connect();try{
 await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(31510001)');
 if(!(await db.query('SELECT 1 FROM supplier_order_statistics WHERE cid=$1 AND cgid=$2 AND purchasing_id=$3 LIMIT 1',[cid,cgid,purchasing_id])).rowCount){await db.query('ROLLBACK');return res.status(404).json({error:'Einkaufskennung nicht gefunden.'})}
 if(supplier_number===null)await db.query('DELETE FROM supplier_statistics_links WHERE cid=$1 AND cgid=$2 AND purchasing_id=$3',[cid,cgid,purchasing_id]);
 else {if(!(await db.query('SELECT 1 FROM suppliers WHERE supplier_number=$1 AND NOT is_collective',[supplier_number])).rowCount){await db.query('ROLLBACK');return res.status(400).json({error:'Lieferant fehlt oder ist ein Sammelkonto.'})}
 await db.query(`INSERT INTO supplier_statistics_links(cid,cgid,purchasing_id,supplier_number,actor_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(cid,cgid,purchasing_id) DO UPDATE SET supplier_number=excluded.supplier_number,actor_id=excluded.actor_id,updated_at=now()`,[cid,cgid,purchasing_id,supplier_number,req.user.id]);}
 await db.query('COMMIT');res.json({ok:true});
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e}finally{db.release()}
});
// Local CRM group contacts. The original source key remains unique; grouping never modifies EasyTec or existing manual supplier links.
router.get('/statistics/groups',async(req,res)=>{
 const {rows}=await pool.query(`SELECT g.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('cid',m.cid,'cgid',m.cgid,'purchasing_id',m.purchasing_id) ORDER BY m.cid,m.cgid,m.purchasing_id) FROM supplier_group_members m WHERE m.group_id=g.id),'[]'::jsonb) AS members FROM supplier_groups g ORDER BY lower(g.name),g.id`);
 res.json(rows);
});
router.put('/statistics/groups',requireRole('admin','purchase'),async(req,res)=>{
 const {id=null,name,contact='',email='',phone=''}=req.body||{};
 if((id!==null&&!uuid(id))||!valid(name,150)||!name.trim()||!valid(contact,150)||!valid(email,250)||!valid(phone,100))return res.status(400).json({error:'Ungültige Gruppenkontaktdaten.'});
 try{
 const args=[id||randomUUID(),name.trim(),contact.trim(),email.trim(),phone.trim()];
 const result=id?await pool.query('UPDATE supplier_groups SET name=$2,contact=$3,email=$4,phone=$5,updated_at=now() WHERE id=$1 RETURNING *',args):await pool.query('INSERT INTO supplier_groups(id,name,contact,email,phone) VALUES($1,$2,$3,$4,$5) RETURNING *',args);
 if(!result.rowCount)return res.status(404).json({error:'Gruppe nicht gefunden.'});res.json(result.rows[0]);
 }catch(e){if(e.code==='23505')return res.status(409).json({error:'Gruppenname existiert bereits.'});throw e}
});
router.put('/statistics/group-link',requireRole('admin','purchase'),async(req,res)=>{
 const {cid,cgid,purchasing_id,group_id}=req.body||{};
 if(![cid,cgid,purchasing_id].every(v=>valid(v))||!purchasing_id||/^\d{4}$/.test(purchasing_id)||!(group_id===null||uuid(group_id)))return res.status(400).json({error:'Ungültige Gruppenzuordnung.'});
 const db=await pool.connect();try{
 await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(31510001)');
 if(group_id===null){await db.query('DELETE FROM supplier_group_members WHERE cid=$1 AND cgid=$2 AND purchasing_id=$3',[cid,cgid,purchasing_id]);}
 else {
 if(!(await db.query('SELECT 1 FROM supplier_order_statistics WHERE cid=$1 AND cgid=$2 AND purchasing_id=$3 LIMIT 1',[cid,cgid,purchasing_id])).rowCount){await db.query('ROLLBACK');return res.status(404).json({error:'Einkaufskennung fehlt.'})}
 if(!(await db.query('SELECT 1 FROM supplier_groups WHERE id=$1',[group_id])).rowCount){await db.query('ROLLBACK');return res.status(404).json({error:'Gruppe fehlt.'})}
 await db.query(`INSERT INTO supplier_group_members(cid,cgid,purchasing_id,group_id,actor_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(cid,cgid,purchasing_id) DO UPDATE SET group_id=excluded.group_id,actor_id=excluded.actor_id,updated_at=now()`,[cid,cgid,purchasing_id,group_id,req.user.id]);}
 await db.query('COMMIT');res.json({ok:true});
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e}finally{db.release()}
});
export default router;
