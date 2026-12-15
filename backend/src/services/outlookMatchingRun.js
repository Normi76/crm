import pool from '../database/pool.js';
import {buildMatcher} from './outlookCustomerMatching.js';
export const matchingLock=31480029;
export const readSettings=async(db=pool)=>(await db.query('SELECT * FROM outlook_matching_settings WHERE id=1')).rows[0];
export async function loadMatcher(db){
 const customers=(await db.query('SELECT id::text,company_name,street,zip_code,phone,email,website FROM customers')).rows;
 const contacts=(await db.query('SELECT id::text,customer_id::text,first_name,last_name,display_name,email,phone,mobile FROM contacts WHERE easytec_inactive_at IS NULL')).rows;
 return buildMatcher(customers,contacts);
}
export async function refreshMatching({automatic=false,actor=null}={}){
 const db=await pool.connect();try{
 await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 const lock=await db.query('SELECT pg_try_advisory_xact_lock($1) AS ok',[matchingLock]);
 if(!lock.rows[0].ok){await db.query('ROLLBACK');return {skipped:'busy'};}
 const enabled=(await db.query("SELECT enabled FROM crm_modules WHERE module_key='outlook_contacts' FOR SHARE")).rows[0]?.enabled;
 const settings=(await db.query('SELECT * FROM outlook_matching_settings WHERE id=1 FOR UPDATE')).rows[0];
 if(!enabled||(automatic&&!settings.automatic)){await db.query('ROLLBACK');return {skipped:'disabled'};}
 const match=await loadMatcher(db);const rows=(await db.query(`SELECT c.* FROM outlook_contacts_cache c LEFT JOIN outlook_contact_qualification q USING(graph_id) WHERE COALESCE(q.category,'unreviewed') NOT IN ('supplier','partner','private','irrelevant')`)).rows;
 const proposed=rows.map(r=>({graph_id:r.graph_id,...match(r)})).filter(r=>r.customer_id);
 const allowAuto=automatic&&settings.auto_confirm;
 await db.query("UPDATE outlook_customer_matches SET customer_id=NULL,score=0,reasons='[]',duplicate_ids='[]',revision=revision+1 WHERE state='suggested'");
 let autoConfirmed=0;
 for(let i=0;i<proposed.length;i+=200){
 const batch=proposed.slice(i,i+200).map(x=>({...x,state:allowAuto&&x.safe_auto?'confirmed':'suggested'}));
 const result=await db.query(`INSERT INTO outlook_customer_matches(graph_id,customer_id,state,score,reasons,duplicate_ids,updated_by)
 SELECT x.graph_id,x.customer_id,x.state,x.score,x.reasons,x.duplicate_ids,$2 FROM jsonb_to_recordset($1::jsonb) AS x(graph_id text,customer_id bigint,state text,score integer,reasons jsonb,duplicate_ids jsonb)
 ON CONFLICT(graph_id) DO UPDATE SET customer_id=excluded.customer_id,state=excluded.state,score=excluded.score,reasons=excluded.reasons,duplicate_ids=excluded.duplicate_ids,updated_by=excluded.updated_by,revision=outlook_customer_matches.revision+1,updated_at=now() WHERE outlook_customer_matches.state='suggested' RETURNING state`,[JSON.stringify(batch),actor]);
 autoConfirmed+=result.rows.filter(x=>x.state==='confirmed').length;
 }
 const suggestions=(await db.query("SELECT count(*)::int AS n FROM outlook_customer_matches m JOIN outlook_contacts_cache c USING(graph_id) WHERE m.state='suggested' AND m.customer_id IS NOT NULL")).rows[0].n;
 await db.query("UPDATE outlook_matching_settings SET last_run=now(),last_error=NULL,last_auto_confirmed=$1 WHERE id=1",[autoConfirmed]);
 await db.query('COMMIT');return {contacts:rows.length,suggestions,autoConfirmed};
 }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
}
export async function matchingAfterSync(){
 try{const settings=await readSettings();if(!settings.automatic)return;const r=await refreshMatching({automatic:true});if(r.skipped==='busy')throw Error('busy');}
 catch(e){console.error('Outlook-Kundenmatching nach Sync:',e.code||'Fehler');await pool.query("UPDATE outlook_matching_settings SET last_error='Automatischer Abgleich fehlgeschlagen oder bereits aktiv. Bitte manuell erneut starten.' WHERE id=1").catch(()=>{});}
}
