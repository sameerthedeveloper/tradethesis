import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.ALGO_DATA_DIR=await mkdtemp(join(tmpdir(),'algo-'));
const {parseNews,alerts,checkAlerts,broker,load}=await import('@tradethesis/core/extra.mjs');

test('news feed is parsed and non-https links are dropped',()=>{
 const item=(t,l)=>`<item><title>${t} - Mint</title><link>${l}</link><pubDate>Wed, 09 Dec 2026 10:00:00 GMT</pubDate><source url="x">Mint</source></item>`;
 const r=parseNews(item('A &amp; B results','https://x.test/1')+item('bad','javascript:alert(1)'));
 assert.equal(r.length,1);assert.equal(r[0].title,'A & B results');
});
test('an alert rings once',async()=>{
 await alerts('SPAL above 250',async()=>200);
 assert.equal((await checkAlerts(async()=>200)).length,0);
 assert.equal((await checkAlerts(async()=>260)).length,1);
 assert.equal((await checkAlerts(async()=>270)).length,0);
});
test('paper broker fills only after approval and only when risk passes',async()=>{
 const deps={today:'2026-12-10',price:async()=>110,ticket:async()=>({date:'2026-12-10',symbol:'SPAL',entry:{status:'triggered'},risk:{pass:true},size:{qty:5,maxLoss:20},plan:{entry:100,stop:96,target:108}})};
 assert.match(await broker('SPAL 10000',deps),/approve/);
 assert.equal((await load()).positions.length,0);
 assert.match(await broker('approve',deps),/Paper fill/);
 assert.equal((await load()).positions.length,1);
 assert.match(await broker('approve',deps),/Nothing is waiting/);
 assert.match(await broker('flatten',deps),/Sold 5 SPAL/);
 const blocked={...deps,ticket:async()=>({...await deps.ticket(),risk:{pass:false,checks:[{name:'Loss limit',ok:false}]}})};
 assert.match(await broker('SPAL',blocked),/Blocked/);
 assert.equal((await load()).pending,null);
});
test('each headline gets a sentiment, with keyword fallback',async()=>{
 const {addSentiment}=await import('@tradethesis/core/sentiment.mjs');
 const items=[{title:'Shares plunge 3% in sell-off'},{title:'Company wins record order'},{title:'AGM on Friday'}];
 const k=await addSentiment(items,null);
 assert.deepEqual(k.items.map(i=>i.sentiment),['negative','positive','neutral']);assert.equal(k.method,'keywords');
 const c=await addSentiment(items,async()=>[{i:3,sentiment:'positive',why:'x'},{i:1,sentiment:'bogus'}]);
 assert.deepEqual(c.items.map(i=>i.sentiment),['negative','positive','positive']);assert.equal(c.method,'mixed');
 assert.equal((await addSentiment(items,async()=>{throw Error('down')})).method,'keywords');
});
test('every skill result gets a sentiment reading with reasons',async()=>{
 const {tradeSignals,scanSignal,alertSignal,positionSignal,overall,findings}=await import('@tradethesis/core/signals.mjs');
 const entry={status:'triggered',high:100,low:96,time:'09:40',price:101,last:97};
 const s=tradeSignals({entry,plan:{entry:101,stop:98,target:107,risk:3},size:{qty:0},odds:{target:20,stop:70,netR:-.4}});
 assert.ok(s.every(x=>x.title&&x.why&&['positive','neutral','negative'].includes(x.sentiment)));
 assert.equal(overall(s).label,'Mostly negative');
 assert.equal(scanSignal({symbol:'A',hits:['Bull flag'],rsi:60,change:1}).sentiment,'positive');
 assert.equal(scanSignal({symbol:'A',hits:['Oversold'],rsi:20,change:-5}).sentiment,'negative');
 assert.equal(alertSignal({symbol:'A',side:'below',price:90,hit:{price:89,at:'today'}}).sentiment,'negative');
 assert.equal(positionSignal({symbol:'A',qty:10,entry:100},120).sentiment,'positive');
 assert.deepEqual(findings('- Net profit rose 12% year on year\n- Revenue fell to ₹100 crore\n\n**Sources**\n- [A long source link title](https://x.test)').map(f=>f.title),['Net profit rose 12% year on year','Revenue fell to ₹100 crore']);
});
test('chat streams each step before the result',async()=>{
 const {POST}=await import('../app/api/chat/route.js');
 const r=await POST(new Request('http://localhost:3000/api/chat',{method:'POST',headers:{host:'localhost:3000','content-type':'application/json'},body:JSON.stringify({message:'/trade DEMO 10000',mode:'demo',stream:true})}));
 const lines=(await r.text()).trim().split('\n').map(JSON.parse);
 assert.match(lines[0].step,/Fetching 5-minute candles for DEMO/);
 assert.equal(lines.at(-1).ok,true);assert.equal(lines.at(-1).result.type,'skill');
});
test('a dealbreaker is not outvoted and a minority is not "mostly"',async()=>{
 const {overall}=await import('@tradethesis/core/signals.mjs');
 const p={sentiment:'positive'},n={sentiment:'neutral'};
 assert.equal(overall([p,p,p,{sentiment:'negative',dealbreaker:true}]).label,'Mixed');
 assert.equal(overall([p,n,n]).label,'Leaning positive');
});
