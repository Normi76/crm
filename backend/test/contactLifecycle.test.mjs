import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkSnapshot,removalLimit,validPurgeBatch,archiveSnapshot} from '../src/services/contactLifecycle.js';
test('Normal Outlook removal preserves archive and guards large losses',()=>{
 assert.equal(removalLimit(4991),25);assert.equal(checkSnapshot(4991,4989,2),null);assert.match(checkSnapshot(4991,4965,26),/Sicherheitsabbruch/);
 assert.match(checkSnapshot(4991,4991,3000),/Sicherheitsabbruch/); // Equal totals do not conceal replaced IDs.
 assert.match(checkSnapshot(4991,0,4991),/Leerer Graph-Bestand/);
 assert.equal(checkSnapshot(0,0,0),null);assert.equal(checkSnapshot(0,100,0),null);
 assert.equal(removalLimit(20),1);assert.match(checkSnapshot(20,18,2),/Sicherheitsabbruch/);
});
test('Inconsistent statistics fail closed',()=>{
 for(const a of [[-1,2,0],[1,1,2],[5,1,0],[1.2,1,1],[1,NaN,0]])assert.throws(()=>checkSnapshot(...a));
});
test('Purge batches accept only known source, unique valid IDs, max 25',()=>{
 assert(validPurgeBatch('outlook',['A+B/C=']));assert(validPurgeBatch('easytec',['1','42']));
 for(const [s,ids] of [['outlook',[]],['outlook',['a','a']],['outlook',['\0']],['outlook',['x'.repeat(2049)]],['outlook',Array.from({length:26},(_,i)=>String(i))],['easytec',[1]],['easytec',['0']],['easytec',['1 OR 1=1']],['manual',['1']]])assert.equal(validPurgeBatch(s,ids),false);
});
test('Guarded archive runs no mutation SQL on suspicious snapshot',async()=>{
 let queries=0;const db={query:async()=>{queries++;return {rows:[{previous:4991,missing:100}]}}};
 assert.match((await archiveSnapshot(db,4891)).reason,/Sicherheitsabbruch/);assert.equal(queries,1);
});
test('Normal snapshot archives, upserts and reactivates in order',async()=>{
 const queries=[];const db={query:async sql=>{queries.push(sql);return queries.length===1?{rows:[{previous:100,missing:1}]}:{rowCount:queries.length-1}}};
 assert.deepEqual(await archiveSnapshot(db,99),{deleted:1,changed:2,reactivated:3});
 assert.match(queries[1],/INSERT INTO outlook_contacts_inactive/);assert.match(queries[2],/a\.crm_position/);assert.match(queries[3],/outlook_reactivated/);
});
