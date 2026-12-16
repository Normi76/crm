import pool from '../database/pool.js';
import {readSupplierStatistics} from './supplierStatistics.js';
import {readSuppliers} from './supplierReader.js';
import {prepareSuppliers} from './supplierMapping.js';
let active=null,timer,stopped=false;
export function startSupplierSync(mode,actor=null){
 if(active||stopped)return null;
 active=run(mode,actor).finally(()=>{active=null});return active;
}
async function run(mode,actor){
 const db=await pool.connect();let locked=false,id;
 try{
  locked=(await db.query('SELECT pg_try_advisory_lock(31510001) AS locked')).rows[0].locked;if(!locked)return;
  const enabled=await db.query("SELECT 1 FROM crm_modules WHERE module_key='suppliers' AND enabled");if(!enabled.rowCount)return;
  if(mode==='automatic'&&!(await db.query('SELECT 1 FROM supplier_schedule WHERE id=1 AND automatic AND next_run<=now()')).rowCount)return;
  await db.query("UPDATE supplier_sync_runs SET status='error',finished_at=now(),error='Vorheriger Lauf unterbrochen.' WHERE status='running'");
  id=(await db.query("INSERT INTO supplier_sync_runs(mode,actor_id,status) VALUES($1,$2,'running') RETURNING id",[mode,actor])).rows[0].id;
  const {suppliers,purchasing,counts}=prepareSuppliers(await readSuppliers());
  const statistics=await readSupplierStatistics();
  counts.statistics=statistics.length;
  await db.query('BEGIN');
  if(!(await db.query("SELECT 1 FROM crm_modules WHERE module_key='suppliers' AND enabled FOR SHARE")).rowCount)throw Error('Modul während Synchronisation deaktiviert.');
  const previous=Number((await db.query('SELECT count(*) FROM suppliers')).rows[0].count);
  const previousPurchasing=Number((await db.query('SELECT count(*) FROM supplier_purchasing')).rows[0].count);
  if(suppliers.length<previous*0.8||purchasing.length<previousPurchasing*0.8)throw Error('Quellbestand um mehr als 20 % reduziert. Import aus Sicherheitsgründen abgebrochen.');
  await db.query('DELETE FROM supplier_purchasing');
  await db.query(`INSERT INTO suppliers(supplier_number,person_id,company_name,is_collective,data,contacts,addresses)
    SELECT x->>'supplier_number',x->>'person_id',x->>'company_name',(x->>'is_collective')::boolean,x-'contacts'-'addresses',x->'contacts',x->'addresses' FROM jsonb_array_elements($1::jsonb) x
    ON CONFLICT(supplier_number) DO UPDATE SET person_id=excluded.person_id,company_name=excluded.company_name,is_collective=excluded.is_collective,data=excluded.data,contacts=excluded.contacts,addresses=excluded.addresses,synced_at=now()`,[JSON.stringify(suppliers)]);
  await db.query('DELETE FROM suppliers WHERE NOT(supplier_number=ANY($1::text[]))',[suppliers.map(s=>s.supplier_number)]);
  await db.query(`INSERT INTO supplier_purchasing(cid,cgid,purchasing_id,person_id,supplier_number,match_state,data)
   SELECT x->>'cid',x->>'cgid',x->>'purchasing_id',x->>'person_id',x->>'supplier_number',x->>'match_state',x FROM jsonb_array_elements($1::jsonb) x`,[JSON.stringify(purchasing)]);
  const oldStats=Number((await db.query('SELECT count(*) FROM supplier_order_statistics')).rows[0].count);
  if(statistics.length<oldStats*0.8)throw Error('Quellbestand der Bestellstatistik um mehr als 20 % reduziert. Import abgebrochen.');
  await db.query('DELETE FROM supplier_order_statistics');
  await db.query(`INSERT INTO supplier_order_statistics(cid,cgid,purchasing_id,order_type,period,orders,volume,source_rows,missing) SELECT x.cid,x.cgid,x.purchasing_id,x.order_type,x.period,x.orders,x.volume,x.source_rows,x.missing FROM jsonb_to_recordset($1::jsonb) AS x(cid text,cgid text,purchasing_id text,order_type text,period integer,orders bigint,volume numeric,source_rows bigint,missing bigint)`,[JSON.stringify(statistics)]);
  await db.query("UPDATE supplier_sync_runs SET status='success',finished_at=now(),counts=$2 WHERE id=$1",[id,JSON.stringify(counts)]);
  await db.query("UPDATE supplier_schedule SET next_run=CASE WHEN automatic THEN now()+interval_minutes*interval '1 minute' ELSE NULL END WHERE id=1");
  await db.query('COMMIT');return counts;
 }catch(e){await db.query('ROLLBACK').catch(()=>{});if(id){await db.query("UPDATE supplier_sync_runs SET status='error',finished_at=now(),error=$2 WHERE id=$1",[id,e.message?.startsWith('Quellbestand')||e.message?.includes('Import abgebrochen')||e.message?.startsWith('Leerer Quellbestand')||e.message?.startsWith('Modul während')?e.message:'EasyTec-/PostgreSQL-Synchronisation fehlgeschlagen. Backend-Log prüfen.']).catch(()=>{});await db.query("UPDATE supplier_schedule SET next_run=CASE WHEN automatic THEN now()+interval_minutes*interval '1 minute' ELSE NULL END WHERE id=1").catch(()=>{});}console.error('Lieferantensync fehlgeschlagen:',e.code||e.name);throw e;
 }finally{if(locked)await db.query('SELECT pg_advisory_unlock(31510001)').catch(()=>{});db.release();}
}
export function startSupplierScheduler(){timer=setInterval(()=>{if(!active&&!stopped)startSupplierSync('automatic')?.catch(()=>{});},30000);}
export async function stopSupplierScheduler(){stopped=true;clearInterval(timer);await active?.catch(()=>{});}
