import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCommand,findEntry,exitPlan,positionSize,riskCheck,tickSize} from '@tradethesis/core/skills.mjs';
import {normalize} from '@tradethesis/core/engine.mjs';
import {POST} from '../app/api/chat/route.js';
const bar=(time,o,h,l,c)=>['2026-12-10T'+time+':00',o,h,l,c,100];

test('commands accept aliases, capital forms and day-first dates',()=>{
 assert.deepEqual(parseCommand('/india-budget spal 10000Rs 10/12/2026','2026-12-10'),{name:'size',symbols:['SPAL'],capital:10000,date:'2026-12-10'});
 assert.deepEqual(parseCommand('/scan SPAL, TCS','2026-12-10').symbols,['SPAL','TCS']);
 assert.ok(parseCommand('/entry SPAL 11/12/2026','2026-12-10').error);
});
test('entry needs a close above the opening range, then stop and target follow',()=>{
 const bars=normalize([bar('09:15',100,102,98,101),bar('09:20',101,102,99,100),bar('09:25',100,101,99,100),bar('09:30',100,104,100,102),bar('09:35',102,104,101,103)]);
 const e=findEntry(bars);
 assert.equal(e.time,'09:40');assert.equal(e.price,103);
 const p=exitPlan(e);assert.equal(p.stop,100);assert.equal(p.target,109);
 const s=positionSize(p,100000);assert.ok(s.qty>0&&s.maxLoss<=1000);
 assert.equal(riskCheck(e,p,s,100000).pass,true);
 assert.equal(riskCheck(e,p,positionSize(p,100),100).pass,false);
 assert.equal(findEntry(bars.slice(0,4)).status,'none');
 assert.equal(tickSize(300),.05);
});
test('chat runs a full skill ticket and help on demo data',async()=>{
 const send=async message=>(await POST(new Request('http://localhost:3000/api/chat',{method:'POST',headers:{host:'localhost:3000','content-type':'application/json'},body:JSON.stringify({message,mode:'demo'})}))).json();
 const j=await send('/trade RELIANCE 100000');assert.equal(j.type,'skill');assert.ok(j.entry.status);
 assert.equal((await send('/help')).skill,'help');
 assert.equal((await send('/scan TCS')).rows.length,1);
});
test('daily candles without an open are filled from the previous close',async()=>{
 const {fillOpen}=await import('@tradethesis/core/groww.mjs');
 const r=fillOpen([['2026-08-24T00:00:00',null,1320,1302,1310,5,null],['2026-08-25T00:00:00',null,1317,1300,1316,5,null]]);
 assert.equal(r[0][1],1310);assert.equal(r[1][1],1310);
});
test('impossible wicks are trimmed, ordinary candles are untouched',async()=>{
 const {trimSpike}=await import('@tradethesis/core/groww.mjs');
 assert.deepEqual(trimSpike(['d',1377.2,142450,1377.2,1436.5,5]),['d',1377.2,1436.5,1377.2,1436.5,5]);
 assert.deepEqual(trimSpike(['d',100,110,2,101,5]),['d',100,110,100,101,5]);
 const normal=['d',100,120,90,105,5];assert.equal(trimSpike(normal),normal);
});
