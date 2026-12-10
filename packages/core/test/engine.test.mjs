import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backtest,normalize,ist,presets} from '../src/engine.mjs';
import {demoRows} from '../src/demo.mjs';
import {csvLine} from '../src/groww.mjs';
const candle=(time,o,h,l,c)=>['2025-09-01T'+time,o,h,l,c,10];
const orb=[candle('09:15:00',100,101,99,100),candle('09:20:00',100,102,99,100),candle('09:25:00',100,101,99,101),candle('09:30:00',101,105,101,104),candle('09:35:00',105,115,99,107)];
const options={strategy:'orb',from:'2025-09-01',to:'2025-09-01',quantity:3,cash:10000,slipBps:0,feeBps:10,flatFee:1};
test('IST conversion and fixture sorting/deduplication',()=>{const b=normalize([orb[1],orb[0],orb[0]]);assert.equal(b.length,2);assert.equal(ist(b[0].t),'2025-09-01T09:15');assert.throws(()=>normalize([candle('09:15:00',100,99,90,100)]));});
test('ORB enters on the next open and resolves ambiguous stop/target conservatively',()=>{const r=backtest(normalize(orb),options),t=r.trades[0];assert.equal(r.trades.length,1);assert.equal(ist(t.entryTime),'2025-09-01T09:35');assert.equal(t.entry,105);assert.equal(t.exit,100.5);assert.match(t.reason,/stop first/);assert.ok(t.net<t.gross);assert.equal(r.net,t.net);});
test('ORB ignores missing opening candles and does not enter on final signal',()=>{assert.equal(backtest(normalize(orb.filter((_,i)=>i!==1)),options).trades.length,0);assert.equal(backtest(normalize(orb.slice(0,-1)),options).trades.length,0);});
test('ORB skips entry if next candle is missing or cash is insufficient',()=>{const bars=[...orb.slice(0,-1),candle('09:40:00',105,115,99,107)];assert.equal(backtest(normalize(bars),options).trades.length,0);assert.equal(backtest(normalize(orb),{...options,cash:100}).trades.length,0);});
test('preset simulations are deterministic, nonempty and never use a same-bar entry',()=>{for(const [strategy,p] of Object.entries(presets)){const b=normalize(demoRows(p.interval)),o={...options,strategy,from:'2025-09-01',to:'2025-10-24'};const v=backtest(b,o);assert.ok(v.trades.length,strategy);assert.deepEqual(v,backtest(b,o));for(const t of v.trades)assert.ok(t.entryTime>t.signal);}});
test('instrument CSV parses quoted commas and escaped quotes',()=>assert.deepEqual(csvLine('NSE,CASH,"Co, Ltd","Say ""Hi"""'),['NSE','CASH','Co, Ltd','Say "Hi"']));
test('current Groww JSON candle timestamps are IST and optional open interest is ignored',()=>{
 const [a,b]=normalize([['2025-09-24T10:30:00',245.95,246.15,245.05,245.6,735060,null],['2025-09-24T10:35:00',245.6,246,245,245.9,5569,0]]);
 assert.equal(new Date(a.t).toISOString(),'2025-09-24T05:00:00.000Z');assert.equal(b.t-a.t,300000);
 assert.equal(a.v,735060);
});
