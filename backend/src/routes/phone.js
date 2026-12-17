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
 const {rows}=await pool.query(`SELECT c.id AS customer_id,c.customer_number AS number,c.company_name AS customer,c.city,NULL::bigint AS contact_id,NULL::text AS contact,c.phone,c.easytec_data->>'mobile' AS mobile,c.easytec_data->>'phone_extension' AS extension,NULL::timestamptz AS inactive_at,'customer' AS source FROM customers c UNION ALL SELECT c.id,c.customer_number,c.company_name,c.city,ct.id,COALESCE(ct.display_name,concat_ws(' ',ct.first_name,ct.last_name)),ct.phone,ct.mobile,ct.easytec_data->>'phone_extension',ct.easytec_inactive_at,ct.source FROM contacts ct JOIN customers c ON c.id=ct.customer_id`);
 const matches=rows.filter(r=>[r.phone,r.mobile,phoneFields(r.phone,r.extension).phoneDial].some(p=>normalize(p)===number)).map(({phone,mobile,extension,...r})=>r);
 const enabled=(await pool.query("SELECT enabled FROM crm_modules WHERE module_key='outlook_contacts'")).rows[0]?.enabled;
 if(enabled){
  const outlook=(await pool.query(`WITH links AS (SELECT graph_id,customer_id::text AS customer_id FROM outlook_customer_matches WHERE state='confirmed' AND customer_id IS NOT NULL UNION SELECT graph_id,partner_key FROM contact_partner_links WHERE kind='customer')
  SELECT a.graph_id,a.display_name AS contact,a.data,a.inactive_at,c.id AS customer_id,c.customer_number AS number,c.company_name AS customer,c.city FROM outlook_contacts_all a JOIN links l USING(graph_id) JOIN customers c ON c.id::text=l.customer_id`)).rows;
  for(const {data,...r} of outlook){const phones=[...(Array.isArray(data.businessPhones)?data.businessPhones:[]),...(Array.isArray(data.homePhones)?data.homePhones:[]),data.mobilePhone];if(phones.some(p=>normalize(p)===number))matches.push({...r,contact_id:null,source:'outlook'});}
 }
 matches.sort((a,b)=>Number(!!a.inactive_at)-Number(!!b.inactive_at));
 res.json({number,matches});
});
export default router;
