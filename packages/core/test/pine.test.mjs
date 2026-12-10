import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toPine,cleanSpec,starter} from '../src/pine.mjs';
import {customStrategy} from '../src/custom.mjs';
import {run} from '../src/library.mjs';
const bars=Array.from({length:600},(_,i)=>{const c=100+i*.1+12*Math.sin(i/9)+4*Math.sin(i/2);return {t:Date.UTC(2023,0,1)+i*86400000,o:c-.3,h:c+1.5,l:c-1.5,c,v:1000};});
const cross={name:'EMA cross',entry:[{left:{type:'ema',n:9},op:'crossUp',right:{type:'ema',n:21}}],exit:[{left:{type:'ema',n:9},op:'crossDown',right:{type:'ema',n:21}}],stopPct:4,targetPct:10};

test('spec becomes Pine v6 with crossover, stop and target',()=>{
 const code=toPine(cross);
 for(const part of ['//@version=6','ema9 = ta.ema(close, 9)','buy1 = ta.crossover(ema9, ema21)','sell1 = ta.crossunder(ema9, ema21)','stop=strategy.position_avg_price * 0.96','limit=strategy.position_avg_price * 1.1'])assert.ok(code.includes(part),part);
});
test('names cannot break out of the Pine string and unknown parts are rejected',()=>{
 assert.ok(!cleanSpec({...cross,name:'x")\nalert("'}).name.includes('"'));
 assert.throws(()=>cleanSpec({...cross,entry:[{left:{type:'eval'},op:'above',right:{type:'close'}}]}));
 assert.throws(()=>cleanSpec({...cross,entry:[]}));
});
test('built strategies backtest',()=>{
 for(const spec of [cross,starter]){const r=run(bars,customStrategy(spec),{stopPct:spec.stopPct,targetPct:spec.targetPct});assert.equal(r.id,'custom');assert.ok(Number.isFinite(r.final));}
 assert.ok(run(bars,customStrategy(cross),{}).trades>0);
});
test('templates are valid and results carry chart data',async()=>{
 const {templates,sentence}=await import('../src/pine.mjs');
 for(const t of templates){
  const r=run(bars,customStrategy(t),{stopPct:t.stopPct,targetPct:t.targetPct});
  assert.equal(r.candles.length,r.curve.length);
  assert.ok(r.markers.every((m,i)=>!i||m.time>=r.markers[i-1].time));
  assert.ok(r.lines.every(l=>l.data.every(p=>Number.isFinite(p.value))));
  assert.match(sentence(t),/^Buy when /);
 }
});
test('coach counts rule hits and only suggests ideas judged on past data, with unseen results attached',async()=>{
 const {ruleStats,optimize,variations}=await import('../src/coach.mjs');
 const s=ruleStats(bars,starter,'2023-01-01');
 assert.equal(s.rules.length,2);assert.ok(s.together<=Math.min(...s.rules.map(r=>r.days)));
 assert.ok(variations(cross).every(v=>v.label&&v.spec.entry.length));
 const o=optimize(bars,cross,{from:'2023-03-01',capital:100000});
 assert.ok(o.ideas.length<=4&&o.ideas.every(i=>Number.isFinite(i.unseen.returnPct)));
 const later=bars.map(b=>new Date(b.t+19800000).toISOString().slice(0,10)<o.split?b:{...b,o:1,h:1,l:1,c:1});
 assert.deepEqual(optimize(later,cross,{from:'2023-03-01',capital:100000}).ideas.map(i=>i.label),o.ideas.map(i=>i.label));
});
test('My library keeps new strategies without overwriting or duplicating',async()=>{
 const {saveMine,getMine,removeMine}=await import('../src/mine.mjs');
 const m=new Map(),store={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 assert.equal(saveMine(cross,store),'EMA cross');
 assert.equal(saveMine(cross,store),'EMA cross');
 assert.equal(saveMine({...cross,stopPct:9},store),'EMA cross (2)');
 assert.equal(saveMine({...cross,stopPct:9},store),'EMA cross (2)');
 assert.equal(getMine(store).length,2);
 assert.equal(removeMine('EMA cross',store).length,1);
});
