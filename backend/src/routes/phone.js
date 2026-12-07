import {Router} from 'express';
import pool from '../database/pool.js';
const router=Router();
import { normalize, phoneFields } from "./phoneNumbers.js";
export { normalize };
router.post('/lookup',async(req,res)=>{
 res.set('Cache-Control','no-store');
 const raw=req.body?.number;
 const number=typeof raw==='string'&&raw.length<=80?normalize(raw):'';
 if(!number)return res.status(400).json({error:'Bitte vollständige Rufnummer mit Vorwahl eingeben.'});
 const {rows}=await pool.query(`SELECT c.id AS customer_id,c.customer_number AS number,c.company_name AS customer,c.city,NULL::bigint AS contact_id,NULL::text AS contact,c.phone,c.easytec_data->>'mobile' AS mobile,c.easytec_data->>'phone_extension' AS extension FROM customers c UNION ALL SELECT c.id,c.customer_number,c.company_name,c.city,ct.id,COALESCE(ct.display_name,concat_ws(' ',ct.first_name,ct.last_name)),ct.phone,ct.mobile,ct.easytec_data->>'phone_extension' FROM contacts ct JOIN customers c ON c.id=ct.customer_id`);
 const matches=rows.filter(r=>[r.phone,r.mobile,phoneFields(r.phone,r.extension).phoneDial].some(p=>normalize(p)===number)).map(({phone,mobile,extension,...r})=>r);
 res.json({number,matches});
});
export default router;
