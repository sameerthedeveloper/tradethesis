import test from 'node:test';
import assert from 'node:assert/strict';
import {newAccount,place,advance,close,flatten,scorecard,free,cancel} from '../src/replay.mjs';
const bar=(time,open,high=open,low=open,close=open)=>({time,open,high,low,close});
const buy={symbol:'TCS',side:'buy',qty:10};

test('a market buy then sell books profit after charges',()=>{
 let s=place(newAccount(100000),buy,bar(1,100));
 assert.equal(s.positions.TCS.qty,10);
 s=place(s,{...buy,side:'sell'},bar(2,110));
 assert.deepEqual(Object.keys(s.positions),[]);
 assert.equal(s.trades[0].gross,100);
 assert.ok(s.trades[0].net<100&&s.trades[0].net>95);
});
test('limit and stop orders wait for the price',()=>{
 let s=place(newAccount(100000),{...buy,order:'limit',price:95},bar(1,100));
 s=advance(s,{TCS:bar(2,100,101,97,99)});assert.equal(s.orders.length,1);
 s=advance(s,{TCS:bar(3,99,99,94,96)});assert.equal(s.positions.TCS.avg,95);
 s=place(s,{...buy,side:'sell',order:'stop',price:90},bar(3,96));
 s=advance(s,{TCS:bar(4,88,89,87,88)});assert.equal(s.trades[0].exit,88,'a gap fills at the open, not the stop price');
});
test('the stop loss wins when one candle touches both stop and target',()=>{
 let s=place(newAccount(100000),{...buy,stopLoss:95,target:105},bar(1,100));
 s=advance(s,{TCS:bar(2,100,106,94,100)});
 assert.equal(s.trades[0].why,'stop loss');assert.equal(s.trades[0].exit,95);
});
test('short selling, partial closes and flipping sides',()=>{
 let s=place(newAccount(100000),{...buy,side:'sell'},bar(1,100));
 assert.equal(s.positions.TCS.qty,-10);
 s=place(s,{...buy,qty:4},bar(2,90));assert.equal(s.positions.TCS.qty,-6);assert.equal(s.trades[0].gross,40);
 s=place(s,{...buy,qty:10},bar(3,90));assert.equal(s.positions.TCS.qty,4);
 s=close(s,'TCS',95,4);assert.equal(scorecard(s).count,3);assert.equal(scorecard(s).winRate,100);
});
test('bad orders are refused',()=>{
 const s=newAccount(1000);
 assert.throws(()=>place(s,{...buy,qty:0},bar(1,100)),/at least 1/);
 assert.throws(()=>place(s,{...buy,qty:1000},bar(1,100)),/Not enough/);
 assert.throws(()=>place(s,{...buy,stopLoss:110},bar(1,100)),/below/);
});
test('square off closes everything and drops waiting orders',()=>{
 let s=place(newAccount(100000),buy,bar(1,100));
 s=place(s,{...buy,order:'limit',price:50},bar(1,100));
 assert.equal(cancel(s,s.orders[0].id).orders.length,0);
 s=flatten(s,{TCS:101},2);
 assert.equal(s.orders.length,0);assert.equal(s.trades.length,1);assert.ok(free(s)>100000);
});
test('a hedged option sale ties up far less money than a naked one',()=>{
 const leg=(symbol,side,strike)=>({symbol,side,qty:65,kind:'option',type:'CE',expiry:'2026-12-15',strike});
 const naked=place(newAccount(500000),leg('a','sell',26000),bar(1,70));
 let hedged=place(newAccount(500000),leg('b','buy',26200),bar(1,25));
 hedged=place(hedged,leg('a','sell',26000),bar(1,70));
 assert.equal(Math.round(500000-free(naked)),202800);
 assert.equal(Math.round(500000-free(hedged)),65*25+65*200);
});
