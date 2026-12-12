// The auto trader. One strategy, on purpose: the opening-range breakout from the chat skills (long only, intraday).
// Every rule that protects money is a constant here, not a setting. The settings can only make it more careful.
import {findEntry,exitPlan} from './skills.mjs';
import {positionSize,riskCheck,charges} from './sizing.mjs';
import {ist} from './engine.mjs';
import {done,dead} from './broker.mjs';

export const LIMITS={
 maxSymbols:3,maxTradesPerDay:3,
 entryFrom:570,entryTo:885,squareOff:900,   // 09:30, 14:45, 15:00 IST
 freshMinutes:10,    // a breakout older than this is not chased
 chasePct:.5,        // nor one the price has already run 0.5% away from
 errorsToHalt:3,minCapital:5000,maxCapital:1e7,minLossPct:.5,maxLossPct:3
};
export const PHRASE='TRADE LIVE';
export const defaults={symbols:[],capital:25000,dailyLossPct:1.5};

export function cleanConfig(c){
 const symbols=[...new Set((Array.isArray(c?.symbols)?c.symbols:[]).map(s=>String(s).trim().toUpperCase()).filter(s=>/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(s)))].slice(0,LIMITS.maxSymbols);
 const capital=Math.round(Number(c?.capital)),loss=Number(c?.dailyLossPct);
 return {
  symbols,
  capital:capital>=LIMITS.minCapital&&capital<=LIMITS.maxCapital?capital:defaults.capital,
  dailyLossPct:loss>=LIMITS.minLossPct&&loss<=LIMITS.maxLossPct?loss:defaults.dailyLossPct
 };
}
// Arming lasts for one trading day. Tomorrow it has to be done again on purpose.
export function arm(state,mode,now){
 if(state.halted)throw Error('Trading is halted: '+state.halted.reason);
 state.day=ist(now).slice(0,10);state.armed={mode,at:now};
 note(state,now,mode==='live'?'Armed with REAL money.':'Armed as a dry run (no real orders).',mode==='live'?'warn':'info');
 return state;
}
export const emptyState=()=>({day:null,armed:null,halted:null,positions:{},traded:[],trades:[],pnl:0,log:[],intents:{},dryDays:[],errors:0,lastTick:null,dry:{}});

const minuteOf=now=>{const s=ist(now);return +s.slice(11,13)*60+ +s.slice(14,16);};
const clock=now=>ist(now).slice(11,16);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function note(state,now,text,kind='info'){state.log.unshift({at:now,kind,text});state.log.length=Math.min(state.log.length,200);}
const ref=now=>'tt'+now.toString(36)+Math.random().toString(36).slice(2,6);

// Sends an order. The intent is saved first, so a crash mid-send is noticed on the next start.
async function send(ctx,intent){
 const {state}=ctx,r=ref(ctx.now);
 state.intents[r]={...intent,ref:r,at:ctx.now,status:'sending'};
 await ctx.save();
 try{
  const placed=await ctx.broker.place({ref:r,...intent});
  Object.assign(state.intents[r],{id:placed.id,status:'sent'});
  await ctx.save();
  return {...placed,ref:r};
 }catch(e){state.intents[r].status='failed';await ctx.save();throw e;}
}
// Waits briefly for the order to finish. Anything still open afterwards is the caller's problem.
async function settle(ctx,id,tries=6){
 let d;
 for(let i=0;i<tries;i++){
  d=await ctx.broker.detail(id);
  if(done.has(d.status)||dead.has(d.status))break;
  await sleep(ctx.wait??800);
 }
 return d;
}

export async function halt(ctx,reason){
 const {state,now}=ctx;
 if(state.halted)return;
 state.halted={reason,at:now};state.armed=null;
 note(state,now,'HALTED: '+reason,'bad');
 await ctx.save();
 // Best effort: get out of anything still open.
 for(const symbol of Object.keys(state.positions))await leave(ctx,symbol,'halt',true).catch(e=>note(state,now,`Could not close ${symbol}: ${e.message}. Check Groww now.`,'bad'));
 await ctx.save();
}

async function close(ctx,symbol,exit,why){
 const {state,now}=ctx,p=state.positions[symbol];
 const net=(exit-p.entry)*p.qty-charges(p.qty,p.entry,exit);
 state.trades.push({symbol,qty:p.qty,entry:p.entry,exit,why,net,opened:p.opened,closed:now});
 state.pnl+=net;delete state.positions[symbol];
 note(state,now,`Sold ${p.qty} ${symbol} at ₹${exit.toFixed(2)} (${why}). ${net>=0?'Made':'Lost'} ₹${Math.abs(net).toFixed(0)}.`,net>=0?'good':'bad');
 await ctx.save();
}
// Leave a position: cancel its protective stop, then sell at market. If the stop already fired, that is the exit.
async function leave(ctx,symbol,why,quiet=false){
 const {state}=ctx,p=state.positions[symbol];
 if(!p)return;
 if(p.stopId){
  const d=await ctx.broker.detail(p.stopId);
  if(done.has(d.status))return close(ctx,symbol,d.avg??p.stop,'stop loss');
  if(!dead.has(d.status)){
   await ctx.broker.cancel(p.stopId);
   const after=await settle(ctx,p.stopId);
   if(done.has(after.status))return close(ctx,symbol,after.avg??p.stop,'stop loss');
   if(!dead.has(after.status)&&!quiet)throw Error(`The stop order for ${symbol} did not cancel.`);
  }
 }
 const sell=await send(ctx,{symbol,side:'SELL',type:'MARKET',qty:p.qty});
 const d=await settle(ctx,sell.id);
 if(!done.has(d.status)){
  state.halted??={reason:`The sell order for ${symbol} is not confirmed. Check Groww now.`,at:ctx.now};
  state.armed=null;note(state,ctx.now,'HALTED: '+state.halted.reason,'bad');await ctx.save();
  throw Error('Sell not confirmed.');
 }
 await close(ctx,symbol,d.avg??await ctx.quote(symbol),why);
}

async function enter(ctx,symbol,entry,plan){
 const {state,config,now}=ctx;
 const size=positionSize(plan,config.capital),risk=riskCheck(entry,plan,size,config.capital);
 if(!risk.pass||!size.qty){note(state,now,`${symbol}: breakout at ${entry.time}, but a safety limit blocks it. No order.`,'warn');state.traded.push(symbol);return;}
 const price=await ctx.quote(symbol);
 if(price>plan.entry*(1+LIMITS.chasePct/100)){note(state,now,`${symbol}: price ₹${price.toFixed(2)} has run past the breakout at ₹${plan.entry}. Not chasing.`,'warn');state.traded.push(symbol);return;}
 state.traded.push(symbol);
 note(state,now,`${symbol}: breakout at ${entry.time}. Buying ${size.qty} (${ctx.broker.name}).`);
 const buy=await send(ctx,{symbol,side:'BUY',type:'MARKET',qty:size.qty});
 const d=await settle(ctx,buy.id);
 if(!d.filled){
  if(!dead.has(d.status)){await ctx.broker.cancel(buy.id).catch(()=>{});const after=await settle(ctx,buy.id,2);if(after.filled)return protect(ctx,symbol,plan,after,buy);}
  note(state,now,`${symbol}: the buy order did not fill (${d.status}). No position.`,'warn');
  return;
 }
 if(!done.has(d.status)){await ctx.broker.cancel(buy.id).catch(()=>{});}
 return protect(ctx,symbol,plan,d,buy);
}
// A position without a stop is not allowed to exist. If the stop cannot be placed, the position is sold and trading stops.
async function protect(ctx,symbol,plan,fill,buy){
 const {state,now}=ctx,entry=fill.avg??await ctx.quote(symbol);
 state.positions[symbol]={symbol,qty:fill.filled,entry,stop:plan.stop,target:plan.target,opened:now,buyId:buy.id};
 note(state,now,`Bought ${fill.filled} ${symbol} at ₹${entry.toFixed(2)}.`,'good');
 await ctx.save();
 try{
  const stop=await send(ctx,{symbol,side:'SELL',type:'SL_M',qty:fill.filled,trigger:plan.stop});
  state.positions[symbol].stopId=stop.id;
  note(state,now,`Stop loss placed at ₹${plan.stop}, target ₹${plan.target}.`);
  await ctx.save();
 }catch(e){
  await halt(ctx,`Could not place the stop for ${symbol} (${e.message}). The position was sold.`);
 }
}

// One pass, every few seconds. ctx: {state,config,now,bars(symbol),quote(symbol),broker,save}
export async function tick(ctx){
 const {state,config,now}=ctx,today=ist(now).slice(0,10),minute=minuteOf(now);
 if(state.day!==today){
  const stale=Object.keys(state.positions);
  Object.assign(state,{day:today,traded:[],trades:[],pnl:0,armed:null,errors:0});
  if(stale.length&&!state.halted)await halt(ctx,`${stale.join(', ')} was still open from an earlier day. Check Groww.`);
 }
 state.lastTick=now;
 if(state.halted||!state.armed)return state;
 try{
  // Protect first: open positions, then the day's loss limit, then new entries.
  for(const symbol of Object.keys(state.positions)){
   const p=state.positions[symbol],price=await ctx.quote(symbol);
   if(p.stopId){const d=await ctx.broker.detail(p.stopId);if(done.has(d.status)){await close(ctx,symbol,d.avg??p.stop,'stop loss');continue;}}
   if(minute>=LIMITS.squareOff)await leave(ctx,symbol,'time exit');
   else if(price>=p.target)await leave(ctx,symbol,'target');
   else if(price<=p.stop)await leave(ctx,symbol,'stop breached');
  }
  const open=await Promise.all(Object.values(state.positions).map(async p=>(await ctx.quote(p.symbol)-p.entry)*p.qty));
  if(state.pnl+open.reduce((s,x)=>s+x,0)<=-config.capital*config.dailyLossPct/100){await halt(ctx,`The day's loss limit of ${config.dailyLossPct}% was reached.`);return state;}
  if(state.armed.mode==='dry'&&minute>=935&&!state.dryDays.includes(today))state.dryDays.push(today);
  const canEnter=minute>=LIMITS.entryFrom&&minute<=LIMITS.entryTo&&state.trades.length+Object.keys(state.positions).length<LIMITS.maxTradesPerDay;
  if(canEnter)for(const symbol of config.symbols){
   if(state.traded.includes(symbol)||state.positions[symbol])continue;
   const session=(await ctx.bars(symbol)).filter(b=>ist(b.t).slice(0,10)===today&&minuteOf(b.t)>=555&&minuteOf(b.t)<930&&b.t+300000<=now);
   const entry=findEntry(session,true);
   if(entry.status!=='triggered')continue;
   if(minute-entry.minute>LIMITS.freshMinutes){note(state,now,`${symbol}: breakout at ${entry.time} is too old to take. Skipped.`,'warn');state.traded.push(symbol);continue;}
   const plan=exitPlan(entry);
   if(plan.refused){note(state,now,`${symbol}: ${plan.refused}`,'warn');state.traded.push(symbol);continue;}
   await enter(ctx,symbol,entry,plan);
   if(state.halted)break;
  }
  state.errors=0;
 }catch(e){
  state.errors++;
  note(state,now,`Error: ${e.message}`,'bad');
  if(state.errors>=LIMITS.errorsToHalt&&!state.halted)await halt(ctx,`${state.errors} errors in a row. Last: ${e.message}`);
 }
 await ctx.save();
 return state;
}

// The big red button.
export async function panic(ctx){
 const {state,now}=ctx;
 note(state,now,'Panic button pressed. Closing everything.','bad');
 await halt(ctx,'Stopped by you.');
 return state;
}

// On a fresh start: an order that was being sent when the app stopped may or may not exist at the broker.
export async function recover(ctx){
 const lost=Object.values(ctx.state.intents).filter(i=>i.status==='sending');
 if(lost.length){for(const i of lost)i.status='unknown';await halt(ctx,'The app stopped while an order was being sent. Check Groww, then re-arm.');}
}

// Why live trading is not yet allowed, in plain words. Empty means it may be armed.
export function liveBlockers({state,config,env,groww,today}){
 const out=[];
 if(!groww)out.push('Groww is not connected.');
 if(!env.GROWW_ALLOW_LIVE_ORDERS||env.GROWW_ALLOW_LIVE_ORDERS!=='1')out.push('Real orders are switched off on this computer. Set GROWW_ALLOW_LIVE_ORDERS=1 in .env.local and restart.');
 if(!config.symbols.length)out.push('Pick at least one stock.');
 if(!state.dryDays.some(d=>d<today))out.push('Finish one full dry-run day first.');
 if(state.halted)out.push('Trading is halted: '+state.halted.reason);
 return out;
}
