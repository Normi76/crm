import {normalize as phone} from '../routes/phoneNumbers.js';
export const norm=v=>String(v??'').toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
const email=v=>String(v??'').trim().toLowerCase();
const contactName=c=>norm(c.display_name||[c.first_name,c.last_name].filter(Boolean).join(' '));
export function findDuplicates(row,people){
 const d=row.data||{}, emails=(d.emailAddresses||[]).map(x=>email(x.address)).filter(Boolean), phones=[...(d.businessPhones||[]),d.mobilePhone].map(phone).filter(Boolean), name=norm(row.display_name||[d.givenName,d.surname].filter(Boolean).join(' '));
 return people.filter(c=>(email(c.email)&&emails.includes(email(c.email)))||(name&&name===contactName(c)&&phones.some(p=>[phone(c.phone),phone(c.mobile)].includes(p)))).map(c=>String(c.id));
}
const publicDomains=new Set('gmail.com googlemail.com outlook.com outlook.de hotmail.com hotmail.de live.de live.com gmx.de gmx.net web.de yahoo.com yahoo.de t-online.de icloud.com me.com aol.com proton.me protonmail.com freenet.de mail.de'.split(' '));
function domain(v){const d=email(v).split('@')[1];return d&&!publicDomains.has(d)?d:'';}
function website(v){try{const s=String(v??'').trim();return s?new URL(s.includes('://')?s:'https://'+s).hostname.toLowerCase().replace(/^www\./,''):'';}catch{return '';}}
export function buildMatcher(customers,contacts){
 const index=new Map(), people=new Map(), byId=new Map();
 const add=(kind,value,id)=>{if(!value)return;const k=kind+'|'+value;if(!index.has(k))index.set(k,new Set());index.get(k).add(String(id));};
 for(const c of customers){const id=String(c.id);byId.set(id,c);add('name',norm(c.company_name),id);add('domain',domain(c.email),id);const w=website(c.website);if(!publicDomains.has(w))add('domain',w,id);add('phone',phone(c.phone),id);add('address',norm(c.street)&&norm(c.zip_code)?norm(c.street)+'|'+norm(c.zip_code):'',id);}
 for(const c of contacts){const id=String(c.customer_id);add('email',email(c.email),id);add('domain',domain(c.email),id);for(const n of [c.phone,c.mobile])add('phone',phone(n),id);if(!people.has(id))people.set(id,[]);people.get(id).push(c);}
 return row=>{
 const d=row.data||{}, a=d.businessAddress||{}, emails=(d.emailAddresses||[]).map(x=>email(x.address)).filter(Boolean), phones=[...(d.businessPhones||[]),d.mobilePhone].map(phone).filter(Boolean), scores=new Map();
 const hit=(kind,values,weight,label)=>{const ids=new Set();for(const v of values)for(const id of index.get(kind+'|'+v)||[])ids.add(id);for(const id of ids){const r=scores.get(id)||{id,score:0,reasons:[]};r.score+=weight;r.reasons.push(label);scores.set(id,r);}};
 hit('name',[norm(row.company)],55,'Firmenname exakt');hit('email',emails,80,'E-Mail eines CRM-Ansprechpartners');hit('domain',emails.map(domain),30,'Geschäftliche E-Mail-Domain');hit('phone',phones,35,'Telefonnummer exakt');hit('address',[norm(a.street)&&norm(a.postalCode)?norm(a.street)+'|'+norm(a.postalCode):''],35,'Straße und PLZ exakt');
 const ranked=[...scores.values()].filter(r=>byId.has(r.id)).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));const top=ranked[0];
 if(!top||top.score<55||ranked[1]&&top.score-ranked[1].score<20)return null;
 const duplicate_ids=findDuplicates(row,people.get(top.id)||[]);
 // Automatic confirmation is deliberately stricter than the proposal score.
 const given=norm(d.givenName),surname=norm(d.surname),company=norm(row.company);
 const personal=given&&surname?emails.filter(e=>/^[^@\s]+@[^@\s]+$/.test(e)&&domain(e)&&! /^(info|office|kontakt|contact|sales|service|support|mail|post|zentrale|einkauf|vertrieb|buchhaltung|rechnung|admin|team)([._+\-]|@)/i.test(e)):[];
 const emailPeople=(people.get(top.id)||[]).filter(c=>personal.includes(email(c.email)));
 const exactPeople=emailPeople.filter(c=>norm(c.first_name)===given&&norm(c.last_name)===surname);
 const safe_auto=Boolean(given&&surname&&company&&ranked.length===1&&top.score>=100&&top.reasons.includes('Firmenname exakt')&&top.reasons.includes('E-Mail eines CRM-Ansprechpartners')&&emailPeople.length===1&&exactPeople.length===1);
 return {customer_id:top.id,score:Math.min(100,top.score),reasons:top.reasons,duplicate_ids,safe_auto};
 };
}
