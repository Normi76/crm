import pool from '../database/pool.js';
import {matchingAfterSync} from './outlookMatchingRun.js';
import {graphClient,configured,mailbox,SyncError} from './outlookContactsGraph.js';
const key='outlook_contacts', lock=31470029;
let active=null,timer=null,stopping=false,controller=null;
export const safeError=e=>e instanceof SyncError?e.message:'Interner Fehler bei Outlook-Kontakten (Datenbank oder Verarbeitung).';
export async function status(){const {rows:[s]}=await pool.query(`SELECT s.*,m.enabled,(SELECT count(*)::int FROM outlook_contacts_cache) AS contact_count FROM outlook_contacts_schedule s JOIN crm_modules m ON m.module_key='outlook_contacts' WHERE s.id=1`);const {rows:history}=await pool.query('SELECT * FROM outlook_contacts_log ORDER BY id DESC LIMIT 100');return {...s,configured:configured(),mailbox,history,running:!!active};}
async function perform(trigger,actor){let db,locked=false,id,transaction=false;
 try{db=await pool.connect();locked=(await db.query('SELECT pg_try_advisory_lock($1) AS ok',[lock])).rows[0].ok;if(!locked)return {skipped:'busy'};
  await db.query("UPDATE outlook_contacts_log SET status='error',finished_at=now(),error_message='Vorheriger Lauf unterbrochen' WHERE status='running'");
  const {rows:[s]}=await db.query(`SELECT s.*,m.enabled,(s.next_run IS NULL OR s.next_run<=now()) AS due FROM outlook_contacts_schedule s JOIN crm_modules m ON m.module_key=$1 WHERE s.id=1`,[key]);
  if(!s?.enabled)return {skipped:'disabled'};if(trigger==='automatic'&&(!s.automatic||!s.due))return {skipped:'not_due'};
  id=(await db.query("INSERT INTO outlook_contacts_log(trigger,actor,status) VALUES($1,$2,'running') RETURNING id",[trigger,actor])).rows[0].id;
  await db.query("UPDATE outlook_contacts_schedule SET next_run=CASE WHEN automatic THEN now()+interval_minutes*interval '1 minute' ELSE NULL END WHERE id=1");
  controller=new AbortController();const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(15*60*1000)]);
  const {contacts,folders}=await graphClient({signal}).collect();signal.throwIfAborted();
  await db.query('BEGIN');transaction=true;
  const enabled=(await db.query('SELECT enabled FROM crm_modules WHERE module_key=$1 FOR SHARE',[key])).rows[0]?.enabled;if(!enabled||stopping)throw new SyncError('Modul deaktiviert oder Backend wird beendet.');
  // Atomic replacement: failure never removes the previous snapshot.
  await db.query('CREATE TEMP TABLE outlook_contacts_stage (LIKE outlook_contacts_cache INCLUDING DEFAULTS INCLUDING INDEXES) ON COMMIT DROP');
  for(let i=0;i<contacts.length;i+=250){signal.throwIfAborted();await db.query(`INSERT INTO outlook_contacts_stage(graph_id,folder,display_name,company,data) SELECT x.id,x.folder,x.name,x.company,x.data FROM jsonb_to_recordset($1::jsonb) AS x(id text,folder text,name text,company text,data jsonb)`,[JSON.stringify(contacts.slice(i,i+250))]);}
  const previous=(await db.query('SELECT count(*)::int AS n FROM outlook_contacts_cache')).rows[0].n;
  if(previous>0&&contacts.length===0)throw new SyncError('Leerer Graph-Bestand bei vorhandenen Kontakten; alter Bestand aus Sicherheitsgründen erhalten.');
  const deleted=await db.query('DELETE FROM outlook_contacts_cache c WHERE NOT EXISTS (SELECT 1 FROM outlook_contacts_stage s WHERE s.graph_id=c.graph_id)');
  const changed=await db.query(`INSERT INTO outlook_contacts_cache(graph_id,folder,display_name,company,data) SELECT graph_id,folder,display_name,company,data FROM outlook_contacts_stage WHERE true ON CONFLICT(graph_id) DO UPDATE SET folder=excluded.folder,display_name=excluded.display_name,company=excluded.company,data=excluded.data WHERE (outlook_contacts_cache.folder,outlook_contacts_cache.display_name,outlook_contacts_cache.company,outlook_contacts_cache.data) IS DISTINCT FROM (excluded.folder,excluded.display_name,excluded.company,excluded.data)`);
  await db.query("UPDATE outlook_contacts_log SET status='success',finished_at=now(),contact_count=$2,folder_count=$3,changed_count=$4,deleted_count=$5 WHERE id=$1",[id,contacts.length,folders,changed.rowCount,deleted.rowCount]);
  await db.query('UPDATE outlook_contacts_schedule SET last_success=now(),next_run=CASE WHEN automatic THEN now()+interval_minutes*interval \'1 minute\' ELSE NULL END WHERE id=1');
  await db.query('COMMIT');transaction=false;await matchingAfterSync();return {ok:true,count:contacts.length};
 }catch(e){if(transaction)await db.query('ROLLBACK').catch(()=>{});if(id)await db.query("UPDATE outlook_contacts_log SET status='error',finished_at=now(),error_message=$2 WHERE id=$1",[id,safeError(e)]).catch(()=>{});throw new SyncError(safeError(e));}
 finally{controller=null;if(db){try{if(locked)await db.query('SELECT pg_advisory_unlock($1)',[lock]);db.release();}catch(e){db.release(e);}}}
}
export function startSync(trigger,actor=null){if(stopping||active)return null;active=perform(trigger,actor).finally(()=>{active=null;});return active;}
async function tick(){try{const {rows:[s]}=await pool.query(`SELECT 1 FROM outlook_contacts_schedule s JOIN crm_modules m ON m.module_key='outlook_contacts' WHERE s.id=1 AND m.enabled AND s.automatic AND (s.next_run IS NULL OR s.next_run<=now())`);if(s){const p=startSync('automatic');if(p)await p;}}catch(e){console.error('Outlook-Kontakte:',safeError(e));}}
async function recover(){let db,locked=false;try{db=await pool.connect();locked=(await db.query('SELECT pg_try_advisory_lock($1) AS ok',[lock])).rows[0].ok;if(locked)await db.query("UPDATE outlook_contacts_log SET status='error',finished_at=now(),error_message='Vorheriger Lauf unterbrochen' WHERE status='running'");}catch(e){console.error('Outlook-Kontakte:',safeError(e));}finally{if(db){try{if(locked)await db.query('SELECT pg_advisory_unlock($1)',[lock]);db.release();}catch(e){db.release(e);}}}}
export function startOutlookScheduler(){stopping=false;timer=setInterval(tick,30000);timer.unref();void recover().then(()=>{if(!stopping)void tick();});}
export async function stopOutlookScheduler(){stopping=true;clearInterval(timer);controller?.abort();await active?.catch(()=>{});}
