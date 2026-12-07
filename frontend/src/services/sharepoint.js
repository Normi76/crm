import {connectMicrosoft,popupRedirectUri} from './microsoftPopup';
import {msal,authReady} from '../auth/msal';
import {InteractionRequiredAuthError} from '@azure/msal-browser';
export const libraryUrl='https://klebsundhartmann.sharepoint.com/sites/KH-CRM/Kundendokumente';
const scopes=['https://graph.microsoft.com/Sites.Selected'];
const base='https://graph.microsoft.com/v1.0/drives/b!ieMqV2aSEkya7ccJplDvgzRWvdL8QdBOv30AZsRPy8HrHudk3IXjRZ6u5hDhr5I2';
async function account(){await authReady;const a=msal.getActiveAccount();if(!a)throw Error('Keine Microsoft-Anmeldung');return a;}
export async function connect(){await connectMicrosoft({account:await account(),scopes});}
async function request(path,options={}){
 const url=new URL(path.startsWith('https:')?path:base+path);
 if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith(new URL(base).pathname+'/'))throw Error('Ungültiger SharePoint-Endpunkt');
 let token;try{token=(await msal.acquireTokenSilent({account:await account(),scopes,redirectUri:popupRedirectUri})).accessToken;}catch(e){if(e instanceof InteractionRequiredAuthError)throw Error('Bitte SharePoint verbinden.');throw e;}
 const r=await fetch(url,{...options,cache:'no-store',headers:{Authorization:`Bearer ${token}`,...options.headers}});
 if(!r.ok){const e=await r.json().catch(()=>({}));const err=Error(`SharePoint HTTP ${r.status}: ${e.error?.message||r.statusText}`);err.status=r.status;throw err;}
 return r.status===204?null:r.json();
}
const enc=encodeURIComponent;
export const categories=['Allgemein','Angebote','Aufträge','Rechnungen','Serviceberichte','Technische Unterlagen','Verträge','Schriftverkehr','Fotos','Sonstiges'];
export function folderName(customer){const n=String(customer.number??'');if(!n||n.length>100||/["*:<>?\/\\|#%\x00-\x1f]/.test(n)||/[. ]$/.test(n))throw Error('Ungültige Kundennummer für SharePoint');return 'Kunde-'+n;}
export async function children(id){let path=id?`/items/${enc(id)}/children?$top=200`:'/root/children?$top=200';const rows=[];while(path){const r=await request(path);rows.push(...r.value);path=r['@odata.nextLink'];}return rows;}
export async function findFolder(parent,name){const path=parent?`/items/${enc(parent)}:/${enc(name)}`:`/root:/${enc(name)}`;try{const x=await request(path);if(!x.folder)throw Error('Name ist bereits durch eine Datei belegt');return x;}catch(e){if(e.status===404)return null;throw e;}}
async function ensure(parent,name){let x=await findFolder(parent,name);if(x)return x;try{return await request(parent?`/items/${enc(parent)}/children`:'/root/children',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,folder:{},'@microsoft.graph.conflictBehavior':'fail'})});}catch(e){if(e.status===409){x=await findFolder(parent,name);if(x)return x;}throw e;}}
export async function list(customer,category){const root=await findFolder(null,folderName(customer));if(!root)return [];if(category){const sub=await findFolder(root.id,category);return sub?(await children(sub.id)).map(x=>({...x,category})):[];}const rows=await children(root.id);const result=rows.filter(x=>x.file).map(x=>({...x,category:'Allgemein'}));for(const f of rows.filter(x=>x.folder)){result.push(...(await children(f.id)).map(x=>({...x,category:f.name})));}return result;}
export async function upload(customer,category,file){if(!categories.includes(category))throw Error('Ungültige Kategorie');if(file.size>200*1024*1024)throw Error('Maximal 200 MiB je Datei');if(!file.size)throw Error('Leere Datei');if(/["*:<>?\/\\|\x00-\x1f]/.test(file.name)||/[. ]$/.test(file.name))throw Error('Ungültiger Dateiname');const root=await ensure(null,folderName(customer));const sub=await ensure(root.id,category);const session=await request(`/items/${enc(sub.id)}:/${enc(file.name)}:/createUploadSession`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:{'@microsoft.graph.conflictBehavior':'fail'}})});const url=new URL(session.uploadUrl);if(url.protocol!=='https:')throw Error('Ungültige Upload-URL');const chunk=10*320*1024;for(let start=0;start<file.size;start+=chunk){const end=Math.min(start+chunk,file.size);const r=await fetch(url,{method:'PUT',headers:{'Content-Range':`bytes ${start}-${end-1}/${file.size}`},body:file.slice(start,end)});if(!r.ok)throw Error(`Upload HTTP ${r.status}: ${file.name}`);if(r.status!==202)return r.json();}throw Error('Upload nicht abgeschlossen');}
export async function remove(id){return request(`/items/${enc(id)}`,{method:'DELETE'});}
export async function download(id){const x=await request(`/items/${enc(id)}`);const url=new URL(x['@microsoft.graph.downloadUrl']);if(url.protocol!=='https:')throw Error('Ungültige Download-URL');const a=document.createElement('a');a.href=url.href;a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.click();}
export async function test(){await request('/root');}
