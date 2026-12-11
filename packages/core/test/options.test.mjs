import test from 'node:test';
import assert from 'node:assert/strict';
import {priceOption,impliedVol,modelChain,chainStats,payoff,payoffAt,strategies,buildStrategy,netGreeks} from '../src/options.mjs';
const near=(a,b,tolerance)=>assert.ok(Math.abs(a-b)<tolerance,`${a} is not near ${b}`);

test('Black-Scholes matches a textbook value and put-call parity',()=>{
 const c=priceOption('CE',100,100,1,.2,.05),p=priceOption('PE',100,100,1,.2,.05);
 near(c.price,10.4506,.001);near(p.price,5.5735,.001);near(c.delta,.6368,.001);
 near(c.price-p.price,100-100*Math.exp(-.05),.001);
 near(impliedVol('CE',priceOption('CE',25000,25100,.02,.15).price,25000,25100,.02),.15,.001);
});
test('at expiry an option is worth its intrinsic value',()=>{
 assert.equal(priceOption('CE',110,100,0,.2).price,10);
 assert.equal(priceOption('PE',110,100,0,.2).price,0);
});
test('payoff finds the limits and break-evens exactly',()=>{
 const call=[{type:'CE',strike:100,side:1,lots:1,price:5}];
 const a=payoff(call,10);
 assert.equal(a.maxProfit,Infinity);assert.equal(a.maxLoss,-50);assert.deepEqual(a.breakevens,[105]);assert.equal(a.premium,-50);
 const spread=[...call,{type:'CE',strike:110,side:-1,lots:1,price:2}],b=payoff(spread,10);
 assert.equal(b.maxProfit,70);assert.equal(b.maxLoss,-30);assert.deepEqual(b.breakevens,[103]);
 const short=payoff([{...call[0],side:-1}],10);
 assert.equal(short.maxLoss,-Infinity);assert.equal(short.maxProfit,50);
 assert.equal(payoffAt(spread,200,10),70);
});
test('every ready-made strategy can be built from a chain',()=>{
 const rows=modelChain(25010,'2026-12-15',Date.parse('2026-12-11T09:00:00Z'));
 const s=chainStats(rows,25010);
 assert.equal(s.atm,25000);assert.ok(s.pcr>0&&s.maxPain&&s.move>0);
 for(const x of strategies){const legs=buildStrategy(x.id,rows,s.atm);assert.ok(legs,x.id);assert.ok(payoff(legs));}
 const condor=payoff(buildStrategy('condor',rows,s.atm));
 assert.ok(Number.isFinite(condor.maxLoss)&&condor.maxProfit>0&&condor.breakevens.length===2);
 assert.ok(netGreeks(buildStrategy('call',rows,s.atm),rows).delta>0);
});

test('chance of profit is high for a far-from-money sale and low for a far-from-money buy',async()=>{
 const {chanceOfProfit}=await import('../src/options.mjs');
 const sold=[{type:'CE',strike:27000,side:-1,lots:1,price:5}],bought=[{...sold[0],side:1}];
 const a=chanceOfProfit(sold,25000,7/365,.13),b=chanceOfProfit(bought,25000,7/365,.13);
 assert.ok(a>.98,String(a));assert.ok(b<.02,String(b));
 assert.equal(chanceOfProfit([],25000,.02,.13),null);
});
