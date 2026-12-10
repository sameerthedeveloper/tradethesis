import assert from 'node:assert/strict';
import {test} from 'node:test';
import {literal,validate,compare,SAMPLE} from '../src/planner.mjs';
import {demoRows} from '../src/demo.mjs';
test('reads stock, quantity and dates from prose',()=>{
 assert.equal(validate(literal(SAMPLE)).plan.quantity,10);
 const p=validate(literal('Buy 25 shares of TCS from 2025-09-01 to 2025-10-24')).plan;
 assert.equal(p.stock,'TCS');assert.equal(p.quantity,25);
});
test('reads rupee budget, exchange, and AM/PM intraday window',()=>{
 const p=validate(literal('Backtest BSE:RELIANCE, ₹5,000, from 2025-09-01 to 2025-10-24, 9:30 AM to 1:00 PM')).plan;
 assert.equal(p.stock,'RELIANCE');assert.equal(p.exchange,'BSE');assert.equal(p.budget,5000);assert.equal(p.start,570);assert.equal(p.end,780);
});
test('refuses ambiguous size and off-session or invalid dates',()=>{
 for(const s of ['Backtest TCS, ₹500 and 4 shares, from 2025-09-01 to 2025-10-24','Backtest TCS, 4 shares, from 2025-09-01 to 2025-10-24, 06:00 to 09:00','Backtest TCS, 4 shares, from 2025-09-01 to 2025-02-31'])assert.equal(validate(literal(s)).plan,null);
});
test('reports chronological split and builds only in-window replay candles',async ()=>{
 const p=validate(literal('Backtest RELIANCE, ₹5,000, from 2025-09-01 to 2025-10-24, 09:30 to 11:00 IST')).plan;
 const r=await compare(p,async k=>demoRows(k),'synthetic');assert.ok(r.checkFrom>r.split);assert.equal(r.replay[0].timestamp.slice(11),'09:30');assert.ok(r.results.every(x=>x.calibration&&x.holdout));
});
