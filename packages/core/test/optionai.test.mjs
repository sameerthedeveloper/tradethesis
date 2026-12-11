import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPlan,sizePlan,planState,watchTrade,cleanAdvice} from '../src/optionai.mjs';

const rows=[{strike:25000,CE:{ltp:150},PE:{ltp:140}},{strike:25200,CE:{ltp:70},PE:{ltp:260}}];
const buy={legs:[{type:'CE',strike:25000,side:'buy'}],stop:110,target1:190,target2:240};
const sell={legs:[{type:'CE',strike:25200,side:'sell'}],stop:100,target1:45,target2:25};

test('keeps a sensible bought and sold plan',()=>{
 const a=cleanPlan(buy,rows,65),b=cleanPlan(sell,rows,65);
 assert.equal(a.entry,150);assert.equal(a.credit,false);assert.deepEqual(a.zone,[147,153]);
 assert.equal(b.entry,70);assert.equal(b.credit,true);
});
test('rejects levels on the wrong side, unknown strikes and empty replies',()=>{
 assert.equal(cleanPlan({...buy,stop:170},rows,65),null);
 assert.equal(cleanPlan({...buy,target1:120},rows,65),null);
 assert.equal(cleanPlan({...sell,stop:50},rows,65),null);
 assert.equal(cleanPlan({...buy,legs:[{type:'CE',strike:31000,side:'buy'}]},rows,65),null);
 assert.equal(cleanPlan({...buy,legs:[]},rows,65),null);
 assert.equal(cleanPlan(null,rows,65),null);
});
test('a spread target cannot exceed what the strikes can pay',()=>{
 const plan=cleanPlan({legs:[{type:'CE',strike:25000,side:'buy'},{type:'CE',strike:25200,side:'sell'}],stop:50,target1:130,target2:500},rows,65);
 assert.equal(plan.entry,80);assert.equal(plan.t2,200);
});
test('lots come from the risk budget',()=>{
 const s=sizePlan(cleanPlan(buy,rows,65),10000);
 assert.equal(s.lots,3);assert.equal(s.risk,7800);assert.equal(s.worst,150*65*3);assert.equal(s.over,false);
 assert.equal(sizePlan(cleanPlan(buy,rows,65),1000).over,true);
});
test('after the first target the stop moves to entry, then exits there',()=>{
 let trade=cleanPlan(buy,rows,65);
 assert.equal(planState(trade,150),'zone');
 const first=watchTrade(trade,()=>195);
 assert.equal(first.exit,null);assert.equal(first.trade.stop,150);
 assert.equal(watchTrade(first.trade,()=>148).exit,'stop at entry');
 assert.equal(watchTrade(trade,()=>105).exit,'stop loss');
 assert.equal(watchTrade(trade,()=>250).exit,'target');
 assert.equal(watchTrade(trade,()=>undefined).exit,null);
});
test('a sold trade profits when the premium falls',()=>{
 const trade=cleanPlan(sell,rows,65);
 assert.equal(watchTrade(trade,()=>20).exit,'target');
 assert.equal(watchTrade(trade,()=>110).exit,'stop loss');
});
test('advice is kept only for contracts that are held',()=>{
 const out=cleanAdvice({advice:[{symbol:'A',action:'exit',why:'x'},{symbol:'B',action:'exit'},{symbol:'A',action:'hold'}]},['A']);
 assert.equal(out.length,1);assert.equal(out[0].action,'exit');assert.equal(out[0].stop,null);
});
