// Fail closed if a snapshot would remove an unusual number of active contacts.
// The fixed cap matches the approved Public Folder synchronization safety limit.
export function removalLimit(previous) {
 if (!Number.isSafeInteger(previous) || previous < 0) throw new Error('Ungültiger vorheriger Kontaktbestand.');
 return Math.min(25,Math.max(1,Math.floor(previous*0.05)));
}
export function checkSnapshot(previous,incoming,missing){
 if (![previous,incoming,missing].every(n=>Number.isSafeInteger(n)&&n>=0)||missing>previous||incoming<previous-missing) throw new Error('Ungültige Snapshot-Statistik.');
 if(previous>0&&incoming===0) return 'Leerer Graph-Bestand bei vorhandenen Kontakten; alter Bestand erhalten.';
 if(missing>removalLimit(previous)) return `Sicherheitsabbruch: ${missing} fehlende Outlook-Kontakte, maximal ${removalLimit(previous)} zulässig. Keine Änderungen. Bestand prüfen.`;
 return null;
}
export const contactStates=['active','inactive','all'];
export const validGraphId=v=>typeof v==='string'&&v.length>0&&v.length<=2048&&!v.includes('\0');
export const validEasyId=v=>typeof v==='string'&&/^[1-9]\d{0,17}$/.test(v);
export function validPurgeBatch(source,ids){return ['outlook','easytec'].includes(source)&&Array.isArray(ids)&&ids.length>0&&ids.length<=25&&new Set(ids).size===ids.length&&ids.every(source==='outlook'?validGraphId:validEasyId);}
// All statements must run in the same transaction, with the Graph sync advisory lock held.
export async function archiveSnapshot(db,contactsCount){
 const {previous,missing}=(await db.query(`SELECT count(*)::int AS previous,
 count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM outlook_contacts_stage s WHERE s.graph_id=c.graph_id))::int AS missing
 FROM outlook_contacts_cache c`)).rows[0];
 const reason=checkSnapshot(previous,contactsCount,missing);
 if(reason) return {reason};
 const deleted=await db.query(`WITH moved AS (
 DELETE FROM outlook_contacts_cache c WHERE NOT EXISTS(SELECT 1 FROM outlook_contacts_stage s WHERE s.graph_id=c.graph_id)
 RETURNING graph_id,folder,display_name,company,data,crm_position
 ), archived AS (
 INSERT INTO outlook_contacts_inactive(graph_id,folder,display_name,company,data,crm_position,inactive_at)
 SELECT graph_id,folder,display_name,company,data,crm_position,now() FROM moved WHERE true
 ON CONFLICT(graph_id) DO UPDATE SET folder=excluded.folder,display_name=excluded.display_name,company=excluded.company,data=excluded.data,crm_position=excluded.crm_position,inactive_at=excluded.inactive_at
 RETURNING graph_id
 ) INSERT INTO contact_management_history(graph_id,action,status,details)
 SELECT graph_id,'outlook_inactive','success',jsonb_build_object('reason','missing_from_complete_snapshot') FROM archived`);
 const changed=await db.query(`INSERT INTO outlook_contacts_cache(graph_id,folder,display_name,company,data,crm_position)
 SELECT s.graph_id,s.folder,s.display_name,s.company,s.data,a.crm_position FROM outlook_contacts_stage s
 LEFT JOIN outlook_contacts_inactive a USING(graph_id) WHERE true
 ON CONFLICT(graph_id) DO UPDATE SET folder=excluded.folder,display_name=excluded.display_name,company=excluded.company,data=excluded.data
 WHERE (outlook_contacts_cache.folder,outlook_contacts_cache.display_name,outlook_contacts_cache.company,outlook_contacts_cache.data)
 IS DISTINCT FROM (excluded.folder,excluded.display_name,excluded.company,excluded.data)`);
 const reactivated=await db.query(`WITH restored AS (
 DELETE FROM outlook_contacts_inactive a USING outlook_contacts_stage s WHERE a.graph_id=s.graph_id RETURNING a.graph_id
 ) INSERT INTO contact_management_history(graph_id,action,status,details)
 SELECT graph_id,'outlook_reactivated','success','{}'::jsonb FROM restored`);
 return {deleted:deleted.rowCount,changed:changed.rowCount,reactivated:reactivated.rowCount};
}
