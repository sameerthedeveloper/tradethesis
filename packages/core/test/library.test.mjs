import {test} from 'node:test';
import assert from 'node:assert/strict';
import {library,run,sma,rsi,settings} from '../src/library.mjs';
const bars=Array.from({length:700},(_,i)=>{const c=100+i*.1+12*Math.sin(i/9)+4*Math.sin(i/2);return {t:Date.UTC(2023,0,1)+i*86400000,o:c-.3,h:c+1.5,l:c-1.5,c,v:1000};});
test('indicators',()=>{
 assert.deepEqual(sma([1,2,3,4],2),[null,1.5,2.5,3.5]);
 assert.equal(rsi([1,2,3,4],2).at(-1),100);
});
test('every strategy runs with its defaults and gives finite results',()=>{
 for(const s of library){const r=run(bars,s.id,{capital:100000});assert.ok(Number.isFinite(r.final)&&r.curve.length>20,s.id);}
});
test('parameters change the result and are clamped to their limits',()=>{
 const a=run(bars,'donchian',{params:{entry:5,exit:3}}),b=run(bars,'donchian',{params:{entry:80,exit:50}});
 assert.notEqual(a.trades,b.trades);
 assert.equal(settings(library.find(s=>s.id==='rsi2'),{period:999}).period,14);
 assert.throws(()=>run(bars,'cross',{params:{fast:90,slow:20}}),/shorter/);
});
test('no look-ahead: later bars do not change earlier equity',()=>{
 for(const s of library){const full=run(bars,s.id).curve,cut=run(bars.slice(0,500),s.id).curve;assert.deepEqual(cut,full.slice(0,cut.length),s.id);}
});
test('a halved price is treated as a split and history is rescaled',async()=>{
 const {adjustSplits}=await import('../src/library.mjs');
 const raw=[{t:0,o:200,h:202,l:198,c:200,v:1},{t:86400000,o:101,h:102,l:99,c:101,v:2}];
 const a=adjustSplits(raw);assert.equal(a.bars[0].c,100);assert.equal(a.splits[0].parts,2);assert.equal(raw[0].c,200);
});
