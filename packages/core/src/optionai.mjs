// Checks what the AI suggests for options, sizes it, and watches the levels. No server imports.
import {payoff} from './options.mjs';

const num=v=>v===null||v===''||!Number.isFinite(Number(v))?null:Number(v);
const text=(v,max=160)=>String(v??'').trim().slice(0,max);
const list=(v,n,max)=>(Array.isArray(v)?v:[]).map(x=>text(x,max)).filter(Boolean).slice(0,n);
const tick=v=>Math.round(v*20)/20;
const pick=(v,options,fallback)=>options.includes(v)?v:fallback;

// What the legs are worth per unit: above zero you paid it, below zero you were paid it.
export function netPremium(legs,priceOf){
 let sum=0;
 for(const l of legs){const price=priceOf(l);if(!(price>=0))return null;sum+=l.side*l.lots*price;}
 return sum;
}
const quoteFrom=rows=>l=>rows.find(r=>r.strike===l.strike)?.[l.type]?.ltp;

// Turns the AI's reply into a plan, or null if any part of it does not make sense against real prices.
// Levels are the premium of the whole position: for a bought trade the stop is below entry, for a sold one above.
export function cleanPlan(raw,rows,lot,ownLegs){
 if(!raw||typeof raw!=='object')return null;
 const wanted=ownLegs??(Array.isArray(raw.legs)?raw.legs.map(l=>({type:l?.type,strike:num(l?.strike),side:l?.side==='sell'?-1:l?.side==='buy'?1:0,lots:1})):[]);
 if(!wanted.length||wanted.length>6)return null;
 if(wanted.some(l=>!['CE','PE'].includes(l.type)||!l.side||!(quoteFrom(rows)(l)>0)))return null;
 if(new Set(wanted.map(l=>l.type+l.strike)).size!==wanted.length)return null;
 const legs=wanted.map(l=>({type:l.type,strike:l.strike,side:l.side,lots:l.lots??1,price:quoteFrom(rows)(l)}));
 const net=netPremium(legs,l=>l.price);
 if(Math.abs(net)<1)return null;
 const credit=net<0,entry=tick(Math.abs(net)),dir=credit?-1:1;
 let stop=num(raw.stop),t1=num(raw.target1),t2=num(raw.target2)??t1;
 if(stop===null||t1===null||stop<0||t1<0||t2<0)return null;
 // The stop must be on the losing side of entry and the targets on the winning side, in order.
 if(!((stop-entry)*dir<0&&(t1-entry)*dir>0&&(t2-t1)*dir>=0))return null;
 // Never promise more than the strikes can pay, or a stop beyond the most that can be lost.
 const shape=payoff(legs,1);
 if(!credit&&Number.isFinite(shape.maxProfit)){const most=entry+shape.maxProfit;if(t1>=most)return null;t2=Math.min(t2,most);}
 if(credit&&Number.isFinite(shape.maxLoss))stop=Math.min(stop,entry-shape.maxLoss);
 let zone=[num(raw.entryLow),num(raw.entryHigh)];
 if(zone.some(v=>v===null||Math.abs(v-entry)>entry*.3))zone=[entry*.98,entry*1.02];
 zone=zone.map(tick).sort((a,b)=>a-b);
 return {name:text(raw.name,60)||'Trade idea',bias:pick(raw.bias,['bullish','bearish','neutral','volatile'],'neutral'),
  confidence:pick(raw.confidence,['low','medium','high'],'low'),legs,lot,credit,entry,zone,stop:tick(stop),t1:tick(t1),t2:tick(t2),
  entryWhen:text(raw.entryWhen),exits:list(raw.exits,4,160),why:list(raw.why,4,160),risks:list(raw.risks,3,160),invalidSpot:num(raw.invalidSpot)};
}

// Lots that keep the loss at the stop within the budget. over means even one lot risks more.
export function sizePlan(plan,budget){
 const perLot=Math.abs(plan.entry-plan.stop)*plan.lot;
 const lots=Math.max(1,Math.min(50,Math.floor(budget/perLot)||0));
 const most=payoff(plan.legs,plan.lot).maxLoss;
 return {lots,risk:perLot*lots,worst:Number.isFinite(most)?Math.abs(most)*lots:Infinity,reward1:Math.abs(plan.t1-plan.entry)*plan.lot*lots,reward2:Math.abs(plan.t2-plan.entry)*plan.lot*lots,over:perLot>budget,ratio:Math.abs(plan.t2-plan.entry)/Math.abs(plan.entry-plan.stop)};
}

// The position's premium now, on the same scale as the plan's levels.
export function levelNow(plan,priceOf){
 const net=netPremium(plan.legs,priceOf);
 return net===null?null:plan.credit?-net:net;
}
export function planState(plan,now){
 if(now===null)return 'unknown';
 const dir=plan.credit?-1:1;
 if((now-plan.stop)*dir<=0)return 'stop';
 if((now-plan.t2)*dir>=0)return 't2';
 if((now-plan.t1)*dir>=0)return 't1';
 return now>=plan.zone[0]&&now<=plan.zone[1]?'zone':'between';
}
// One step of watching a live paper trade: exit at the stop or final target; after the first target the stop moves to entry.
export function watchTrade(trade,priceOf){
 const now=levelNow(trade,priceOf),state=planState(trade,now);
 if(state==='stop')return {exit:trade.trailed?'stop at entry':'stop loss',trade};
 if(state==='t2')return {exit:'target',trade};
 if(state==='t1'&&!trade.trailed)return {exit:null,trade:{...trade,trailed:true,stop:trade.entry}};
 return {exit:null,trade};
}

export function cleanAdvice(raw,symbols){
 const seen=new Set();
 return (Array.isArray(raw?.advice)?raw.advice:[]).flatMap(a=>{
  if(!symbols.includes(a?.symbol)||seen.has(a.symbol))return [];
  seen.add(a.symbol);
  const price=v=>num(v)>0?tick(num(v)):null;
  return [{symbol:a.symbol,action:pick(a.action,['hold','exit','tighten'],'hold'),stop:price(a.stop),target:price(a.target),why:text(a.why,220)}];
 });
}
