import {setTimeout as delay} from 'node:timers/promises';
// Graph app-only, fixed mailbox; writes only via explicitly enabled CRM routes.
const tenant='d4ce7a14-6ba6-4988-9d6b-7bfddd871061';
const client='7336b3ee-c0de-4dbf-82c1-a5ae96e17fc6';
export const mailbox='geschaeftskontakte@klebs-hartmann.de';
const root='https://graph.microsoft.com/v1.0/users/'+encodeURIComponent(mailbox);
const fields='id,parentFolderId,displayName,givenName,surname,companyName,department,jobTitle,emailAddresses,businessPhones,homePhones,mobilePhone,businessAddress,lastModifiedDateTime';
export const configured=()=>!!process.env.OUTLOOK_CONTACTS_CLIENT_SECRET?.trim();
const sleep=(ms,signal)=>delay(ms,undefined,{signal}).catch(()=>{throw new SyncError('Synchronisation abgebrochen.');});
export class SyncError extends Error {constructor(message){super(message);this.name='SyncError';}}
async function json(url,options,stage,fetcher,signal){
 for(let i=0;i<5;i++){
  signal?.throwIfAborted(); let r;
  try {r=await fetcher(url,{...options,redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)});}catch{if(signal?.aborted)throw new SyncError('Synchronisation abgebrochen.');if(i===4)throw new SyncError(stage+': Netzwerkfehler oder Timeout');await sleep(500*2**i,signal);continue;}
  if(r.ok){try{return await r.json();}catch{throw new SyncError(stage+': Ungültige JSON-Antwort');}}
  const status=r.status;const retry=r.headers.get('retry-after');await r.body?.cancel().catch(()=>{});
  if(![429,500,502,503,504].includes(status)||i===4)throw new SyncError(`${stage}: HTTP ${status}`);
  const ms=retry===null?1000*2**i:/^\d+$/.test(retry)?Number(retry)*1000:Date.parse(retry)-Date.now();
  if(ms>120000)throw new SyncError(`${stage}: HTTP ${status}, erneuter Versuch im nächsten Lauf`);
  await sleep(Math.max(1000,Number.isFinite(ms)?ms:1000*2**i),signal);
 }
}
export function graphClient({fetcher=fetch,secret=process.env.OUTLOOK_CONTACTS_CLIENT_SECRET,signal}={}){
 let token,expires=0;
 async function access(){if(!secret?.trim())throw new SyncError('Client Secret fehlt in der serverseitigen .env.');if(token&&Date.now()<expires)return token;
  const data=await json(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:client,client_secret:secret,grant_type:'client_credentials',scope:'https://graph.microsoft.com/.default'})},'Entra-Token',fetcher,signal);
  if(typeof data.access_token!=='string'||!data.access_token)throw new SyncError('Entra-Token fehlt.');token=data.access_token;expires=Date.now()+Math.max(0,Number(data.expires_in||0)-90)*1000;return token;
 }
 async function get(url){const u=new URL(url);if(u.origin!=='https://graph.microsoft.com'||u.username||u.password||u.hash||![('/v1.0/users/'+mailbox+'/').toLowerCase(),(`/v1.0/users('${mailbox}')/`).toLowerCase()].some(prefix=>decodeURIComponent(u.pathname).toLowerCase().startsWith(prefix)))throw new SyncError('Unerwartete Graph-Pagination-URL.');return json(u.href,{method:'GET',headers:{Authorization:'Bearer '+await access(),Prefer:'IdType="ImmutableId"',Accept:'application/json'}},'Graph',fetcher,signal);}
 async function* pages(path){let next=root+path;const seen=new Set();while(next){signal?.throwIfAborted();if(typeof next!=='string'||seen.has(next)||seen.size>=20000)throw new SyncError('Ungültige oder zu lange Graph-Pagination.');seen.add(next);const data=await get(next);if(!Array.isArray(data.value))throw new SyncError('Graph-Liste fehlt.');yield* data.value;next=data['@odata.nextLink'];}}
 async function test(){await get(root+'/contacts?$top=1&$select=id');await get(root+'/contactFolders?$top=1&$select=id');return {ok:true,mailbox};}
 async function collect(){const result=new Map(),folders=new Set(),queue=[];function add(c,folder){if(typeof c?.id!=='string'||!c.id)throw new SyncError('Kontakt ohne ID.');result.set(c.id,{id:c.id,folder,name:c.displayName||[c.givenName,c.surname].filter(Boolean).join(' '),company:c.companyName||'',data:c});if(result.size>100000)throw new SyncError('Sicherheitslimit: 100.000 Kontakte.');}
  for await(const c of pages('/contacts?$top=100&$select='+fields))add(c,'Kontakte (Standard)');
  async function enqueue(path,parent){for await(const f of pages(path)){if(typeof f?.id!=='string'||!f.id)throw new SyncError('Kontaktordner ohne ID.');if(folders.has(f.id))continue;folders.add(f.id);if(folders.size>10000)throw new SyncError('Sicherheitslimit: 10.000 Ordner.');queue.push({id:f.id,name:parent?parent+' / '+(f.displayName||'Ordner'):f.displayName||'Ordner'});}}
  await enqueue('/contactFolders?$top=100&$select=id,displayName','');
  for(let i=0;i<queue.length;i++){const f=queue[i],path='/contactFolders/'+encodeURIComponent(f.id);for await(const c of pages(path+'/contacts?$top=100&$select='+fields))add(c,f.name);await enqueue(path+'/childFolders?$top=100&$select=id,displayName',f.name);}
  return {contacts:[...result.values()],folders:folders.size};
 }
 // No automatic retries for writes: a lost response may mean a successful creation.
 const contactPath=(id,folderId)=> (folderId?'/contactFolders/'+encodeURIComponent(folderId):'')+'/contacts'+(id?'/'+encodeURIComponent(id):'');
 async function write(method,id,body,etag,folderId){
  const url=root+contactPath(id,folderId);
  let response;const bearer=await access();
  try {response=await fetcher(url,{method,redirect:'error',headers:{Authorization:'Bearer '+bearer,Prefer:'IdType="ImmutableId"','Content-Type':'application/json',Accept:'application/json',...(etag?{'If-Match':etag}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});}catch{throw new SyncError('Graph-Schreibstatus unklar. Erst synchronisieren und prüfen, nicht erneut speichern.');}
  if(!response.ok){const status=response.status;await response.body?.cancel().catch(()=>{});throw new SyncError('Graph-Schreibzugriff: HTTP '+status+(status>=500?' – Ergebnis prüfen, nicht erneut speichern.':''));}
  try{const data=await response.json();if(!data.id)throw Error();return data;}catch{throw new SyncError('Graph-Schreibstatus unklar. Synchronisieren und prüfen.');}
 }
 async function readContact(id,folderId){return get(root+contactPath(id,folderId));}
 return {test,collect,readContact,createContact:body=>write('POST',null,body),updateContact:(id,body,etag,folderId)=>write('PATCH',id,body,etag,folderId)};
}
