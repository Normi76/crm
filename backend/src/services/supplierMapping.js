export function prepareSuppliers(raw){
 const suppliers=new Map(), people=new Map(), keys=new Set();
 for(const row of raw.suppliers){
  if(!row.supplier_number||!row.person_id||!row.company_name||suppliers.has(row.supplier_number))throw Error('Ungültiger oder mehrfacher Lieferantenschlüssel. Import abgebrochen.');
  const s={...row,is_collective:/^\s*@@|\bKONTO\s+PRO\s+DIVERSE\b|\bSAMMELKONTO\b/i.test(row.company_name),contacts:[],addresses:[]};
  suppliers.set(s.supplier_number,s);const p=people.get(s.person_id)||[];p.push(s);people.set(s.person_id,p);
 }
 if(!suppliers.size||!raw.purchasing.length)throw Error('Leerer Quellbestand. Vorhandene Daten bleiben erhalten.');
 for(const field of ['contacts','addresses'])for(const row of raw[field]){const s=suppliers.get(row.supplier_number);if(s&&!s[field].some(x=>JSON.stringify(x)===JSON.stringify(row)))s[field].push(row);}
 const counts={suppliers:suppliers.size,contacts:0,addresses:0,collective:0,purchasing:raw.purchasing.length,exact:0,person_only:0,ambiguous:0,unmatched:0};
 for(const s of suppliers.values()){counts.contacts+=s.contacts.length;counts.addresses+=s.addresses.length;counts.collective+=Number(s.is_collective);}
 const purchasing=raw.purchasing.map(row=>{
  const {cid,cgid,purchasing_id,person_id}=row;
  if(!cid||!cgid||!purchasing_id)throw Error('Unvollständiger Einkaufsschlüssel. Import abgebrochen.');
  const key=JSON.stringify([cid,cgid,purchasing_id]);if(keys.has(key))throw Error('Doppelter Einkaufsschlüssel. Import abgebrochen.');keys.add(key);
  const s=suppliers.get(purchasing_id), candidates=people.get(person_id)||[];
  // Only the verified main company scope and an exact key are auto-linked.
  const match_state=cid==='~'&&cgid==='~'&&s&&s.person_id===person_id?'exact':candidates.length>1||s?'ambiguous':candidates.length===1?'person_only':'unmatched';
  counts[match_state]++;return {...row,match_state,supplier_number:match_state==='exact'?s.supplier_number:null};
 });
 return {suppliers:[...suppliers.values()],purchasing,counts};
}
