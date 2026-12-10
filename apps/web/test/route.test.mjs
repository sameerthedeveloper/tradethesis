import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POST} from '../app/api/chat/route.js';
import {isReadTool} from '@tradethesis/core/mcp.mjs';
const send=(message,mode='demo',host='localhost:3000')=>POST(new Request('http://localhost:3000/api/chat',{method:'POST',headers:{host,'content-type':'application/json'},body:JSON.stringify({message,mode})}));
test('GOLDBEES and 5k budget are parsed and the chat asks for missing dates only',async()=>{
 const r=await send('Backtest ₹5k of NSE:GOLDBEES between 9:15 and 10:30 IST');
 const j=await r.json();
 assert.equal(j.type,'clarify');assert.equal(j.fields.stock,'GOLDBEES');assert.equal(j.fields.budget,5000);assert.equal(j.questions.length,1);assert.match(j.questions[0],/dates/);
});
test('a named supported intraday strategy produces its own holdout and a replay',async()=>{
 const r=await send('Backtest ₹5,000 of NSE:GOLDBEES from 2025-09-01 to 2025-10-24, 09:30 to 11:00 using VWAP');
 const j=await r.json();
 assert.equal(j.type,'backtest');assert.equal(j.source,'Synthetic demo');assert.equal(j.results.length,1);assert.equal(j.results[0].strategy,'vwap');assert.ok(j.replay.length>2);assert.equal(j.replay[0].timestamp.slice(11),'09:30');assert.ok(j.split<j.checkFrom);
});
test('unknown strategies are not silently simulated and external hosts are rejected',async()=>{
 const r=await send('Backtest NSE:TCS, 10 shares, from 2025-09-01 to 2025-10-24 using Ichimoku');assert.equal((await r.json()).type,'clarify');
 assert.equal((await send('Backtest TCS','demo','somewhere.example')).status,403);
});
test('MCP policy never forwards order or account tools',()=>{
 for(const name of ['place_order','get_order_status','get_holdings','get_portfolio','modify_order'])assert.equal(isReadTool({name,annotations:{readOnlyHint:true}}),false);
 assert.equal(isReadTool({name:'get_quote',annotations:{readOnlyHint:true}}),true);
 assert.equal(isReadTool({name:'get_quote',annotations:{destructiveHint:true}}),false);
});
