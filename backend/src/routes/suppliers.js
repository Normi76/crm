import {Router} from 'express';
import pool from '../database/pool.js';
import {requireRole} from '../middleware/auth.js';
import {startSupplierSync} from '../services/supplierSync.js';
import statisticsRouter from './supplierStatistics.js';
const router=Router(),admin=requireRole('admin');
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.use(statisticsRouter);
router.get('/',async(req,res)=>{
 const {rows}=await pool.query(`SELECT s.supplier_number,s.company_name,s.person_id,s.is_collective,s.data,s.synced_at,
  EXISTS(SELECT 1 FROM supplier_purchasing p WHERE p.supplier_number=s.supplier_number AND p.data->>'blocked'='1') AS blocked,
  jsonb_array_length(s.contacts) AS contact_count FROM suppliers s ORDER BY lower(company_name),supplier_number`);
 res.json(rows);
});
router.get('/status',async(req,res)=>{
 const [schedule,runs,counts]=await Promise.all([pool.query('SELECT * FROM supplier_schedule WHERE id=1'),pool.query('SELECT * FROM supplier_sync_runs ORDER BY id DESC LIMIT 20'),pool.query('SELECT match_state,count(*)::int AS count FROM supplier_purchasing GROUP BY match_state')]);
 res.json({schedule:schedule.rows[0],runs:runs.rows,counts:counts.rows});
});
router.get('/unmatched',async(req,res)=>{
 const {rows}=await pool.query(`SELECT cid,cgid,purchasing_id,person_id,match_state,data->>'description' AS description FROM supplier_purchasing WHERE match_state<>'exact' ORDER BY cid,cgid,purchasing_id`);res.json(rows);
});
router.get('/detail',async(req,res)=>{
 const id=req.query.number;if(typeof id!=='string'||!id||id.length>100)return res.status(400).json({error:'Ungültige Lieferantennummer.'});
 const {rows}=await pool.query(`SELECT s.*,COALESCE((SELECT jsonb_agg(p.data ORDER BY p.purchasing_id) FROM supplier_purchasing p WHERE p.supplier_number=s.supplier_number),'[]') AS purchasing,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id::text,'number',c.customer_number,'name',c.company_name)) FROM customers c WHERE c.easytec_person_id=s.person_id),'[]') AS customers FROM suppliers s WHERE s.supplier_number=$1`,[id]);
 if(!rows.length)return res.status(404).json({error:'Lieferant nicht gefunden.'});res.json(rows[0]);
});
router.put('/schedule',admin,async(req,res)=>{
 const {automatic,interval_minutes}=req.body||{};if(typeof automatic!=='boolean'||![15,30,60,120,240,720,1440].includes(interval_minutes))return res.status(400).json({error:'Ungültige Einstellungen.'});
 const {rows}=await pool.query(`UPDATE supplier_schedule SET automatic=$1,interval_minutes=$2,next_run=CASE WHEN $1 THEN now()+$2::int*interval '1 minute' ELSE NULL END WHERE id=1 RETURNING *`,[automatic,interval_minutes]);res.json(rows[0]);
});
router.post('/sync',admin,async(req,res)=>{const job=startSupplierSync('manual',req.user.id);if(!job)return res.status(409).json({error:'Synchronisation läuft bereits.'});job.catch(()=>{});res.status(202).json({ok:true});});
export default router;
