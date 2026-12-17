import {withPhone} from '../routes/phoneNumbers.js';
const text=v=>typeof v==='string'?v.trim():'';
const label=v=>text(v).normalize('NFKC').toLocaleLowerCase('de-DE').replace(/\s+/g,' ');
export function markDuplicates(rows){
 const index=new Map();
 for(const row of rows){
  const keys=new Set((row.emails||[]).map(label).filter(x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)).map(x=>'email:'+x));
  if(label(row.name)&&label(row.company))keys.add('name:'+JSON.stringify([label(row.name),label(row.company)]));
  for(const key of keys){if(!index.has(key))index.set(key,new Set());index.get(key).add(row.key);}
  row.duplicateKeys=[...keys];
 }
 return rows.map(({duplicateKeys,...row})=>({...row,possibleDuplicate:duplicateKeys.some(k=>index.get(k).size>1)}));
}
const strings=a=>Array.isArray(a)?a.map(text).filter(Boolean):[];
const emails=a=>Array.isArray(a)?a.map(x=>text(x?.address)).filter(Boolean):[];
function make(row){const r=withPhone(row);return {...r,phones:[...new Set([r.phoneDisplay,...(r.phones||[]),r.mobile].map(text).filter(Boolean))],emails:[...new Set((r.emails||[]).map(text).filter(Boolean))]};}
export async function readDirectory(db,role){
 const modules=Object.fromEntries((await db.query("SELECT module_key,enabled FROM crm_modules WHERE module_key IN ('outlook_contacts','suppliers')")).rows.map(r=>[r.module_key,r.enabled===true]));
 const supplierAllowed=modules.suppliers===true&&['admin','gf','purchase'].includes(role);
 const {rows:customers}=await db.query(`SELECT ct.id::text AS id,ct.source,ct.easytec_inactive_at AS inactive_at,ct.customer_id::text AS customer_id,c.company_name AS company,c.customer_number,COALESCE(NULLIF(ct.display_name,''),concat_ws(' ',ct.first_name,ct.last_name)) AS name,COALESCE(ct.crm_position,ct.position) AS position,ct.crm_position,ct.position AS easytec_position,ct.department,ct.phone,ct.easytec_data->>'phone_extension' AS "phoneExtension",ct.mobile,ct.email FROM contacts ct JOIN customers c ON c.id=ct.customer_id`);
 const rows=customers.map(r=>make({...r,key:'contact:'+r.id,source:r.source==='easytec'?'easytec':'crm',emails:[r.email],links:[{kind:'customer',key:r.customer_id,name:r.company,number:r.customer_number}],editable:true}));
 if(modules.outlook_contacts){
  const {rows:contacts}=await db.query(`SELECT graph_id,display_name,company,crm_position,inactive_at,data->>'jobTitle' AS outlook_position,data->>'department' AS department,data->'emailAddresses' AS addresses,data->'businessPhones' AS business_phones,data->'homePhones' AS home_phones,data->>'mobilePhone' AS mobile FROM outlook_contacts_all`);
  const {rows:links}=await db.query(`SELECT m.graph_id,'customer' AS kind,c.id::text AS key,c.company_name AS name,c.customer_number AS number FROM outlook_customer_matches m JOIN customers c ON c.id=m.customer_id WHERE m.state='confirmed' UNION SELECT l.graph_id,'customer',c.id::text,c.company_name,c.customer_number FROM contact_partner_links l JOIN customers c ON c.id::text=l.partner_key WHERE l.kind='customer'`);
  if(supplierAllowed)links.push(...(await db.query(`SELECT l.graph_id,'supplier' AS kind,s.supplier_number AS key,s.company_name AS name,s.supplier_number AS number FROM contact_partner_links l JOIN suppliers s ON s.supplier_number=l.partner_key WHERE l.kind='supplier' AND NOT s.is_collective AND s.supplier_number !~ '^[0-9]{4}$'`)).rows);
  const map=new Map();for(const {graph_id,...link} of links){if(!map.has(graph_id))map.set(graph_id,[]);map.get(graph_id).push(link);}
  for(const r of contacts){const phones=[...strings(r.business_phones),...strings(r.home_phones)];const {addresses,business_phones,home_phones,...rest}=r;rows.push(make({...rest,key:'outlook:'+r.graph_id,id:r.graph_id,source:'outlook',name:r.display_name,position:r.crm_position??r.outlook_position,phone:phones[0],phones,emails:emails(addresses),links:map.get(r.graph_id)||[],editable:true}));}
 }
 if(supplierAllowed){const {rows:suppliers}=await db.query("SELECT supplier_number,company_name,contacts FROM suppliers WHERE NOT is_collective AND supplier_number !~ '^[0-9]{4}$'");for(const s of suppliers){if(!Array.isArray(s.contacts))continue;for(const [i,c] of s.contacts.entries()){if(!c||typeof c!=='object')continue;rows.push(make({key:'supplier:'+JSON.stringify([s.supplier_number,i]),id:null,source:'easytec',name:[c.name1,c.name2,c.name3].map(text).filter(Boolean).join(' '),company:s.company_name,position:c.position,phone:c.phone,phoneExtension:c.phone_extension,mobile:c.mobile,emails:[c.email],links:[{kind:'supplier',key:s.supplier_number,name:s.company_name,number:s.supplier_number}],inactive_at:null,editable:false}));}}}
 return {items:markDuplicates(rows),outlookEnabled:!!modules.outlook_contacts,supplierAllowed};
}
