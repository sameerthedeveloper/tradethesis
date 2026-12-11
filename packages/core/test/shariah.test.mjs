import test from 'node:test';
import assert from 'node:assert/strict';
import {SYMBOLS,STARTERS,isShariah,keepShariah,assertShariah} from '../src/shariah.mjs';
import {judgeScreen} from '../src/screen.mjs';

test('only listed stocks get through',()=>{
 assert.equal(SYMBOLS.length,208);
 assert.equal(new Set(SYMBOLS).size,208);
 assert.ok(STARTERS.every(isShariah));
 assert.deepEqual(keepShariah(['tcs','HDFCBANK','ITC','INFY']),['tcs','INFY']);
 assert.equal(assertShariah(' infy '),'INFY');
 assert.throws(()=>assertShariah('HDFCBANK'),/not on the Shariah list/);
});

const facts={business:{status:'pass',activity:'Software'},marketCapCr:1000,debtCr:50,depositsCr:100,totalIncomeCr:200,impureIncomeCr:4,sources:[{title:'Filing',url:'https://example.com/a'}]};
test('the screen passes only when every check is known and inside its limit',()=>{
 const ok=judgeScreen(facts);
 assert.equal(ok.verdict,'pass');
 assert.deepEqual(ok.checks.map(c=>c.value),[5,10,2]);
});
test('one breach fails, a missing figure or source leaves it unclear',()=>{
 assert.equal(judgeScreen({...facts,debtCr:300}).verdict,'fail');
 assert.equal(judgeScreen({...facts,business:{status:'fail'}}).verdict,'fail');
 assert.equal(judgeScreen({...facts,debtCr:null}).verdict,'unclear');
 assert.equal(judgeScreen({...facts,sources:[{url:'javascript:alert(1)'}]}).verdict,'unclear');
 assert.throws(()=>judgeScreen(null));
});
