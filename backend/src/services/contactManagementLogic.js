export const clean=v=>String(v??'').trim();
export const normalized=v=>clean(v).toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
export const email=v=>clean(v).toLowerCase();
export const phones=d=>[...(d?.businessPhones||[]),d?.mobilePhone].map(x=>clean(x).replace(/\D/g,'')).filter(x=>x.length>=6);
export const emails=d=>(d?.emailAddresses||[]).map(x=>email(x.address)).filter(Boolean);
export function duplicateReason(a,b){
 if(a.graph_id===b.graph_id)return '';
 const ad=a.data||{},bd=b.data||{};
 if(emails(ad).some(e=>emails(bd).includes(e)))return 'Identische E-Mail-Adresse';
 const an=normalized(a.display_name),bn=normalized(b.display_name);
 if(an&&an===bn&&phones(ad).some(p=>phones(bd).includes(p)))return 'Name und Telefonnummer identisch';
 if(an&&an===bn&&normalized(a.company)&&normalized(a.company)===normalized(b.company))return 'Name und Firma identisch';
 return '';
}
const strings=['givenName','surname','displayName','companyName','department','jobTitle','mobilePhone'];
const addr=['street','city','state','postalCode','countryOrRegion'];
export function contactPayload(input,original={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Ungültige Kontaktdaten.');
 const out={};const val=(v,max=255)=>{if(typeof v!=='string'||v.length>max||v.includes('\0'))throw Error('Ungültiges Kontaktfeld.');return v.trim();};
 for(const k of strings)if(Object.hasOwn(input,k))out[k]=val(input[k]);
 if(Object.hasOwn(input,'email')){const v=val(input.email);if(v&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw Error('E-Mail-Adresse ungültig.');const old=original.emailAddresses||[];out.emailAddresses=[...(v?[{name:out.displayName||original.displayName||v,address:v}]:[]),...old.slice(1).map(x=>({name:x.name||x.address,address:x.address}))];}
 if(Object.hasOwn(input,'phone')){const v=val(input.phone,100);out.businessPhones=[...(v?[v]:[]),...(original.businessPhones||[]).slice(1)];}
 if(Object.hasOwn(input,'businessAddress')){const a=input.businessAddress;if(!a||typeof a!=='object')throw Error('Ungültige Adresse.');out.businessAddress={};for(const k of addr)out.businessAddress[k]=Object.hasOwn(a,k)?val(a[k]):clean(original.businessAddress?.[k]);}
 if(!clean(out.displayName??original.displayName))throw Error('Anzeigename erforderlich.');
 return out;
}
export function cacheData(d){const keys=['id','parentFolderId','displayName','givenName','surname','companyName','department','jobTitle','emailAddresses','businessPhones','homePhones','mobilePhone','businessAddress','lastModifiedDateTime','changeKey'];return Object.fromEntries(keys.filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]]));}
