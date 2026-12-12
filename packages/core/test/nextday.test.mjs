import test from 'node:test';
import assert from 'node:assert/strict';
import {nextDay,pivots,nextWorkingDay,decide} from '../src/nextday.mjs';
import {runSkill,parseCommand} from '../src/skills.mjs';
import {demoRows} from '../src/demo.mjs';
import {normalize,ist} from '../src/engine.mjs';
import {interpret} from '../src/smart.mjs';
import {needsParams} from '../src/params.mjs';

test('pivots use the classic formulas',()=>{
 const p=pivots({h:110,l:90,c:100});
 assert.deepEqual([p.p,p.r1,p.s1,p.r2,p.s2],[100,110,90,120,80]);
});
test('levels sit on the right side and every plan has its stop below entry',()=>{
 const bars=normalize(demoRows('1day')),r=nextDay(bars,100000),close=bars.at(-1).c;
 assert.equal(r.resistances.length,3);assert.equal(r.supports.length,3);
 assert.ok(r.resistances.every((x,i,a)=>x.price>close&&(!i||x.price>a[i-1].price)));
 assert.ok(r.supports.every((x,i,a)=>x.price<close&&(!i||x.price<a[i-1].price)));
 assert.deepEqual(r.plans.map(p=>p.kind),['breakout','dip']);
 for(const p of r.plans){
  assert.ok(p.stop<p.entry&&p.entry<p.target&&p.reward>=1.49,p.kind);
  assert.ok(p.size.maxLoss<=1000.01,'risks no more than 1% of capital');
 }
});
test('a stock at its high still gets resistances',()=>{
 const bars=Array.from({length:40},(_,i)=>({t:i,o:100+i,h:101+i,l:99+i,c:101+i,v:1000}));
 assert.equal(nextDay(bars,10000).resistances.length,3);
});
test('the skill builds today from 5-minute candles when the daily one is not in yet',async()=>{
 const daily=demoRows('1day'),today=ist(normalize(daily).at(-1).t).slice(0,10);
 const load=async(_,interval)=>interval==='1day'?daily.slice(0,-1):demoRows(interval);
 const out=await runSkill(parseCommand('/nextday SPAL 25000',today),load,today);
 assert.equal(out.skill,'nextday');assert.equal(out.session,today);// The demo day stops at 15:00, so the skill says it may not be over.
 assert.equal(out.closed,false);
 assert.ok(Math.abs(out.day.close-normalize(daily).at(-1).c)<1e-9);
});
test('plain words reach the skill',()=>{
 for(const t of ['reliance tomorrow','after market analysis of reliance','next day levels for reliance'])assert.equal(interpret(t),'/nextday RELIANCE',t);
 for(const t of ['plan for tomorrow reliance','trade plan for the next working day reliance','tomorrow’s plan reliance','plan reliance'])assert.equal(interpret(t),'/plan RELIANCE',t);
 assert.ok(needsParams('/plan'));assert.ok(needsParams('/nextday'));
 assert.equal(needsParams('/nextday TCS 10000'),null);
 assert.equal(parseCommand('/tomorrow TCS','2026-12-11').name,'nextday');
});

test('the next working day skips the weekend',()=>{
 assert.equal(nextWorkingDay('2026-12-10'),'2026-12-11');
 assert.equal(nextWorkingDay('2026-12-11'),'2026-12-14');
 assert.equal(nextWorkingDay('2026-12-12'),'2026-12-14');
});
test('chart and news each vote, and the plan says so',()=>{
 const base=nextDay(normalize(demoRows('1day')),100000);
 const chart=base.signals.filter(s=>s.sentiment==='positive').length>base.signals.filter(s=>s.sentiment==='negative').length?1:-1;
 const items=n=>({items:Array.from({length:3},()=>({title:'x',sentiment:n>0?'positive':'negative',risk:true}))});
 const withNews=decide({...base,signals:[{sentiment:'positive'},{sentiment:'positive'}]},items(1));
 assert.equal(withNews.stance.label,'Worth planning');
 const against=decide({...base,signals:[{sentiment:'positive'},{sentiment:'positive'}]},items(-1));
 assert.equal(against.stance.label,'Wait for the open');
 assert.ok(against.stance.why.some(w=>/disagree/.test(w)));
 const both=decide({...base,signals:[{sentiment:'negative'}]},items(-1));
 assert.equal(both.stance.label,'Stand aside');
 assert.ok(both.before.some(b=>/3 headlines/.test(b)));
 assert.ok(chart===1||chart===-1);
 assert.equal(decide({...base,signals:[{sentiment:'positive'}]},{items:[],error:'down'}).stance.label,'Worth planning');
});
