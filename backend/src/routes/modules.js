import { Router } from "express";
import pool from "../database/pool.js";
import { requireRole } from "../middleware/auth.js";
const router = Router();
router.get("/", async (req,res,next) => {
  try {
    const {rows} = await pool.query("SELECT module_key, enabled FROM crm_modules ORDER BY module_key");
    res.json(Object.fromEntries(rows.map(r=>[r.module_key,r.enabled])));
  } catch(error) { next(error); }
});
router.put("/:key", requireRole("admin"), async (req,res,next) => {
  if(!["sales_campaigns","offer_followups","outlook_contacts","suppliers"].includes(req.params.key) || typeof req.body?.enabled !== "boolean") return res.status(400).json({error:"Ungültiges Modul oder Status."});
  let client;
  try {
    client=await pool.connect();
    await client.query("BEGIN");
    const actor=await client.query("SELECT role,active FROM users WHERE id=$1 FOR UPDATE",[req.user.id]);
    if(actor.rows[0]?.role!=="admin" || !actor.rows[0]?.active) {await client.query("ROLLBACK");return res.status(403).json({error:"Administratorberechtigung erforderlich."});}
    const result=await client.query("UPDATE crm_modules SET enabled=$1, updated_at=now(), updated_by=$2 WHERE module_key=$3 RETURNING module_key,enabled",[req.body.enabled,req.user.id,req.params.key]);
    if(!result.rowCount) {await client.query("ROLLBACK");return res.status(404).json({error:"Modul fehlt."});}
    await client.query("COMMIT");
    res.json(result.rows[0]);
  } catch(error) {if(client) await client.query("ROLLBACK").catch(()=>{});next(error);} finally {client?.release();}
});
export default router;
