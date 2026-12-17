import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plainOfferText,canSeeInternal,isMain,summarizePositions,headerSql,positionsSql,readOfferDetail,decodeFields} from '../src/services/offerDetail.js';
test('RTF: German Unicode, hexadecimal fallback, escaped braces, text line breaks',()=>{
 const raw=Buffer.from(String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl{\f0 Arial;}}{\*\generator RichEdit;}\uc1 Sch\u228\'e4tzung\par Gr\'fc\'dfe \{Text\} \tab 50 \u8364?}`,'ascii');
 assert.equal(plainOfferText(raw),'Schätzung\nGrüße {Text} \t50 €');
});
test('RTF hidden destinations and binary content are excluded',()=>{
 assert.equal(plainOfferText(String.raw`{\rtf1 Visible {\pict 1234}{\object Secret}{\field{\*\fldinst HYPERLINK "secret"}{\fldrslt Link}}\par End}`),'Visible Link\nEnd');
 assert.equal(plainOfferText(Buffer.from('Motor\r\n18,5 kW\0','utf16le')),'Motor\r\n18,5 kW');
});
test('sum only unsuppressed level-one rows; surcharge amount is used as stored',()=>{
 const rows=[{ebene:1,unterdr:null,objekt:'N',gespreis:1594.90},{ebene:1,unterdr:' ',objekt:'Z',gespreis:326.95},{ebene:2,unterdr:'K',gespreis:1000},{ebene:3001,unterdr:'K',gespreis:500},{ebene:1,unterdr:'P',gespreis:100}];
 assert.equal(isMain(rows[1]),true);assert.equal(isMain(rows[4]),false);assert.deepEqual(summarizePositions(rows,1921.85),{mainCount:2,internalCount:3,positionSum:1921.85,difference:0});
 assert.equal(summarizePositions(rows,1900).difference,-21.85);
 assert.equal(summarizePositions([{ebene:1,gespreis:null}],100).positionSum,null);
 assert.equal(summarizePositions([],100).difference,null);
});
test('scope fixed, SQL parameterized, sales queries exclude suppressed rows and cost fields',()=>{
 for(const q of [headerSql,positionsSql(),positionsSql(true)]){assert.match(q,/CONID='~' AND CID='3' AND CGID='~' AND projektnummer=@number/);assert.match(q,/^SELECT /);assert.doesNotMatch(q,/\b(?:matek|lohnek|lohnfest|matfest|faktor|mengfakt|lohnvk|matvk|NUmatek|KalkLfdNr)\b/i);}
 assert.match(positionsSql(false),/AND ebene=1/);assert.doesNotMatch(positionsSql(true),/AND ebene=1/);assert.equal(canSeeInternal('admin'),true);assert.equal(canSeeInternal('gf'),true);assert.equal(canSeeInternal('sales'),false);
});
const head={number:'123456789-1',customer_number:'12345',wert:100,deckblatt:Buffer.from(String.raw`{\rtf1 Hallo}`)};
function fixture(heads=[head],rows=[{ebene:1,unterdr:null,gespreis:100,ltext:Buffer.from('Motor')},{ebene:2,unterdr:'K',gespreis:100,ltext:Buffer.from('Intern')}]){
 const calls=[];const db={request(){return {input(k,v){if(k==='number')assert.equal(v,head.number);},async query(sql){calls.push(sql);return {recordset:sql===headerSql?heads:sql.includes("ETAngHierarchie")?[]:sql.includes("@base")?[{number:head.number}]:rows};}}}};const pg={async query(sql,args){assert.match(sql,/^SELECT /);assert.deepEqual(args,['12345']);return {rows:[{company_name:'Test GmbH'}]}}};return {db,pg,calls};
}
test('sales never receives internal rows even if unexpected rows are returned by SQL',async()=>{
 const f=fixture();const r=await readOfferDetail({...f,number:head.number,customerNumber:'12345',role:'sales'});assert.equal(r.main.length,1);assert.equal(r.main[0].ltext,'Motor');assert.equal(r.header.deckblatt,'Hallo');assert.equal(r.header.customer.company_name,'Test GmbH');assert(!Object.hasOwn(r,'internal'));assert(!Object.hasOwn(r.summary,'internalCount'));assert.match(f.calls[1],/AND ebene=1/);
});
test('management may view internal rows without including their price in the displayed sum',async()=>{
 const r=await readOfferDetail({...fixture(),number:head.number,role:'gf'});assert.equal(r.internal.length,1);assert.equal(r.summary.positionSum,100);assert.equal(r.summary.difference,0);
});
test('invalid role, missing/duplicate header, mismatched customer and oversized offers fail closed',async()=>{
 for(const [f,args,status] of [[fixture(),{role:'service'},403],[fixture([]),{role:'sales'},404],[fixture([head,head]),{role:'admin'},409],[fixture(),{role:'sales',customerNumber:'999'},409],[fixture([head],Array.from({length:2001},()=>({ebene:1,gespreis:1}))),{role:'admin'},413],[fixture(),{role:'sales',number:'x'.repeat(21)},400]]){
  await assert.rejects(readOfferDetail({...f,number:head.number,...args}),e=>e.status===status);
 }
});
test('text size limit is visible and no binary content is returned',()=>{
 assert.deepEqual(decodeFields({ltext:null,ltext_bytes:65537},['ltext']),{ltext:'',ltext_limited:true});
 assert.deepEqual(decodeFields({ltext:Buffer.from('abc'),ltext_bytes:3},['ltext']),{ltext:'abc'});
});
