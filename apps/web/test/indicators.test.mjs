import test from 'node:test';
import assert from 'node:assert/strict';
import {sma,ema,rsi,macd,vwap,heikinAshi,group,minutes,weeks,technicals} from '@tradethesis/core/indicators.mjs';
const bar=(time,close,volume=10)=>({time,open:close,high:close+1,low:close-1,close,volume});
test('averages and oscillators',()=>{
 assert.deepEqual(sma([1,2,3,4],2),[null,1.5,2.5,3.5]);
 assert.deepEqual(ema([2,4,6],2).map(x=>x&&+x.toFixed(3)),[null,3,5]);
 const rising=Array.from({length:60},(_,i)=>100+i);
 assert.equal(rsi(rising).at(-1),100);
 assert.ok(macd(rising).line.at(-1)>0);
});
test('vwap restarts each day and Heikin Ashi keeps its range valid',()=>{
 const v=vwap([bar(33300,10),bar(33600,20),bar(86400+33300,50)]);
 assert.deepEqual(v,[10,15,50]);
 assert.ok(heikinAshi([bar(0,10),bar(1,20)]).every(b=>b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)));
});
test('bars join into 15-minute buckets from 09:15 and into Monday weeks',()=>{
 const five=[0,300,600,900].map((s,i)=>bar(33300+s,10+i));
 const g=group(five,minutes(15));
 assert.equal(g.length,2);assert.equal(g[0].close,12);assert.equal(g[0].volume,30);assert.equal(g[0].time,33300);
 const day=d=>Date.parse(d)/1000;
 assert.equal(group([bar(day('2026-12-04'),1),bar(day('2026-12-07'),2),bar(day('2026-12-08'),3)],weeks).length,2);
});
test('technical reading is positive in a steady climb',()=>{
 const t=technicals(Array.from({length:250},(_,i)=>bar(i*86400,100+i+(i%3))));
 assert.ok(t.length>=4&&t.filter(x=>x.sentiment==='positive').length>=3);
});
test('candles route serves joined bars and rejects bad input',async()=>{
 delete process.env.GROWW_TOTP_TOKEN;delete process.env.GROWW_TOTP_SECRET;delete process.env.GROWW_ACCESS_TOKEN;
 const {GET}=await import('../app/api/candles/route.js');
 const call=q=>GET(new Request('http://localhost:3000/api/candles?'+q,{headers:{host:'localhost:3000'}}));
 const d=await (await call('symbol=DEMO&tf=1h')).json();
 assert.ok(d.bars.length>50&&d.bars.every((b,i)=>!i||b.time>d.bars[i-1].time));
 assert.equal((await call('symbol=DEMO&tf=3m')).status,400);
});
