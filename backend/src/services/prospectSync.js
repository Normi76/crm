import pool from '../database/pool.js';
import {openEasyTec} from '../database/easytec.js';
let timer, running, stopped=false;
export async function syncProspects(actor=null){
 const pg=await pool.connect();let locked=false;
 try{
 locked=(await pg.query('SELECT pg_try_advisory_lock(315402) AS ok')).rows[0].ok;
 if(!locked)throw Object.assign(Error('Interessentenimport läuft bereits.'),{publicStatus:409});
 let rows;const db=await openEasyTec();try{rows=(await db.request().query(`SELECT LTRIM(RTRIM(r.Id)) AS prospect_number,LTRIM(RTRIM(r.PersonId)) AS person_id,LTRIM(RTRIM(p.Name1)) AS company_name,p.Name2 AS name2, LTRIM(RTRIM(CONCAT(a.Street,' ',a.StreetNo))) AS street,a.PostCode AS zip_code,a.City AS city,a.Country AS country,c.eMail AS email,c.HomePage AS website, LTRIM(RTRIM(CONCAT(c.TelCountryCode,' ',c.TelAreaCode,' ',c.TelNumber))) AS phone FROM dbo.BaRole r JOIN dbo.BaPerson p ON r.PersonId=p.PersonId LEFT JOIN dbo.BaAddress a ON r.AddressId=a.AddressId LEFT JOIN dbo.BaCommInfo c ON r.CommInfoId=c.CommInfoId WHERE r.RoleId='320' AND NULLIF(LTRIM(RTRIM(r.Id)),'') IS NOT NULL AND NULLIF(LTRIM(RTRIM(p.Name1)),'') IS NOT NULL`)).recordset;}finally{await db.close();}
 if(!rows.length||new Set(rows.map(r=>r.prospect_number)).size!==rows.length)throw Object.assign(Error('Leerer Bestand oder doppelte Interessentennummern. Import abgebrochen.'),{publicStatus:409});
 const old=Number((await pg.query('SELECT count(*) FROM easytec_prospects WHERE active')).rows[0].count);
 if(old>20&&rows.length<old*0.8)throw Object.assign(Error('Bestand um mehr als 20 % geschrumpft. Import zum Schutz abgebrochen.'),{publicStatus:409});
 await pg.query('BEGIN');await pg.query('UPDATE easytec_prospects SET active=false');
 for(const r of rows)await pg.query(`INSERT INTO easytec_prospects(prospect_number,person_id,company_name,data) VALUES($1,$2,$3,$4) ON CONFLICT(prospect_number) DO UPDATE SET person_id=excluded.person_id,company_name=excluded.company_name,data=excluded.data,synced_at=now(),active=true`,[r.prospect_number,r.person_id,r.company_name,JSON.stringify(r)]);
 await pg.query("INSERT INTO contact_management_history(actor_id,action,status,details) VALUES($1,'prospect_sync','success',$2)",[actor,JSON.stringify({count:rows.length})]);
 await pg.query("UPDATE prospect_schedule SET last_run=now(),last_status='OK',next_run=now()+interval_minutes*interval '1 minute' WHERE id=1");await pg.query('COMMIT');return {count:rows.length};
 }catch(e){await pg.query('ROLLBACK').catch(()=>{});if(locked)await pg.query("UPDATE prospect_schedule SET last_run=now(),last_status='Fehler – Backend-Protokoll prüfen',next_run=now()+interval_minutes*interval '1 minute' WHERE id=1").catch(()=>{});throw e;}finally{if(locked)await pg.query('SELECT pg_advisory_unlock(315402)').catch(()=>{});pg.release();}
}
async function tick(){if(stopped||running)return;running=(async()=>{try{const due=await pool.query("SELECT 1 FROM prospect_schedule WHERE id=1 AND enabled AND next_run<=now() AND EXISTS(SELECT 1 FROM crm_modules WHERE module_key='outlook_contacts' AND enabled)");if(due.rowCount)await syncProspects();}catch(e){console.error('Interessenten-Sync:',e.message);}})();try{await running;}finally{running=null;}}
export function startProspectScheduler(){timer=setInterval(tick,60000);timer.unref?.();}
export async function stopProspectScheduler(){stopped=true;clearInterval(timer);await running;}
