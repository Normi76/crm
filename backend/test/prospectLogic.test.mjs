import test from 'node:test';import assert from 'node:assert/strict';import {customerCandidates,suggestions,campaignDuplicate,validDate} from '../src/services/prospectLogic.js';
const p={prospect_number:'00012',person_id:'001',company_name:'Muster GmbH',data:{email:'info@muster.example',city:'Mainz'}};
const c={graph_id:'a',company:'Muster GmbH',data:{emailAddresses:[{address:'person@muster.example'}]}};
test('PersonId und Name ohne doppelte Kandidaten',()=>assert.deepEqual(customerCandidates(p,[{id:1,easytec_person_id:'001',company_name:'Muster GmbH'}]).map(x=>x.reason),['PersonId identisch']));
test('Unabhängige Firmen werden nicht verbunden',()=>assert.equal(customerCandidates(p,[{id:2,easytec_person_id:'002',company_name:'Andere'}]).length,0));
test('Eindeutiger Vorschlag',()=>assert.equal(suggestions([p],[c],'00012')[0].graph_id,'a'));
test('Mehrdeutige Vorschläge werden unterdrückt',()=>assert.equal(suggestions([p,{...p,prospect_number:'00013'}],[c],'00012').length,0));
test('Kampagnendublette',()=>assert.equal(campaignDuplicate({data:{company_name:'MUSTER GmbH'}},p),true));
test('Datum validiert',()=>{assert.equal(validDate('2026-02-29'),false);assert.equal(validDate('2026-12-16'),true);});
