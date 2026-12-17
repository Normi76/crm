import { Router } from "express";
import pool from "../database/pool.js";

import {readDirectory} from "../services/contactDirectory.js";
import lifecycleRouter from "./contactLifecycle.js";
import { withPhone } from "./phoneNumbers.js";
import { requireRole } from "../middleware/auth.js";
const router = Router();
router.use("/lifecycle",lifecycleRouter);
router.patch('/:id/position', requireRole('admin','sales','gf','service'), async (req,res)=>{
 const {position,expected}=req.body||{};
 if(!/^[1-9]\d{0,17}$/.test(req.params.id)||!(position===null||typeof position==='string'&&position.length<=255)||!(expected===null||typeof expected==='string'&&expected.length<=255))return res.status(400).json({error:'Ungültige Funktion'});
 const r=await pool.query(`UPDATE contacts SET crm_position=$1::text WHERE id=$2 AND crm_position IS NOT DISTINCT FROM $3::text RETURNING COALESCE(crm_position,position) AS position,crm_position,position AS easytec_position`,[position===null?null:position.trim(),req.params.id,expected]);
 if(!r.rowCount)return res.status(409).json({error:'Kontakt fehlt oder wurde geändert. Bitte neu laden.'});
 res.json(r.rows[0]);
});

router.get("/directory", async (req,res,next)=>{
 try {res.set('Cache-Control','no-store');res.json(await readDirectory(pool,req.user.role));}catch(e){next(e);}
});
router.get("/", async (req, res) => {
  const result = await pool.query(`
    SELECT
      ct.id, ct.easytec_inactive_at,
      ct.customer_id AS "customerId",
      c.company_name AS customer,
      c.customer_number AS "customerNumber",
      COALESCE(
        ct.display_name,
        concat_ws(' ', ct.first_name, ct.last_name)
      ) AS name,
      COALESCE(ct.crm_position,ct.position) AS position,
      ct.crm_position, ct.position AS easytec_position,
      ct.department,
      ct.phone,
      ct.easytec_data->>'phone_extension' AS "phoneExtension",
      ct.mobile,
      ct.email
    FROM contacts ct
    JOIN customers c ON c.id = ct.customer_id
    ORDER BY ct.last_name, ct.first_name
  `);

  res.json(result.rows.map(row => ({
    ...withPhone(row),
    id: Number(row.id),
    customerId: Number(row.customerId)
  })));
});

export default router;
