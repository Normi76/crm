import test from 'node:test';
import assert from 'node:assert/strict';
import {invoiceType,invoiceAmount} from '../src/services/invoiceRevenue.js';
import {readFileSync} from 'node:fs';
test('shared invoice policy',()=>{assert.equal(invoiceType,"rechnungstyp='A'");assert.equal(invoiceAmount,'zuwachs_netto');});
for(const name of ['dashboard','reports','customerActivity','customerBusiness']) test(name+' uses signed increments',()=>{const s=readFileSync(new URL('../src/routes/'+name+'.js',import.meta.url),'utf8');for(const line of s.split('\n').filter(l=>l.includes('FROM dbo.ETOffenePosten'))){assert.ok(line.includes('${invoiceAmount}'));assert.ok(line.includes('${invoiceType}')||line.includes('${invoice}'));assert.ok(!line.includes('SUM(endwert_netto)'));}});
