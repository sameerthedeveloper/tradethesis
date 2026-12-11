// The Nifty option chain, from Groww or worked out for demo mode.
import {growwEnabled,niftyContracts,niftyChain,match,quote} from '@tradethesis/core/groww.mjs';
import {modelChain,LOT,STEP,priceOption,yearsLeft} from '@tradethesis/core/options.mjs';
import {marketOpen} from '@tradethesis/core/live.mjs';
import {candles,latest} from './market.mjs';

// The next few Tuesdays, for demo mode only.
function demoExpiries(){
 const out=[];let t=Date.now()+19800000;
 while(out.length<5){if(new Date(t).getUTCDay()===2)out.push({date:new Date(t).toISOString().slice(0,10),lot:LOT});t+=86400000;}
 return out;
}
const number=v=>Number.isFinite(Number(v))?Number(v):null;
function side(strike,type,q,spot,expiry){
 if(!q)return null;
 const g=q.greeks??{},iv=number(g.iv);
 // Fill any Greek Groww leaves out from the same implied volatility.
 const model=iv>0?priceOption(type,spot,strike,yearsLeft(expiry),iv/100):{};
 return {ltp:number(q.ltp),oi:number(q.open_interest),volume:number(q.volume),iv,symbol:q.trading_symbol,
  delta:number(g.delta)??model.delta??null,gamma:number(g.gamma)??model.gamma??null,theta:number(g.theta)??model.theta??null,vega:number(g.vega)??model.vega??null};
}
// wanted is an expiry date; the nearest one is used if it is missing or unknown.
export async function loadChain(wanted){
  const live=growwEnabled();
  const expiries=live?await niftyContracts():demoExpiries();
  if(!expiries.length)throw Error('No Nifty expiries were found.');
  const chosen=expiries.find(e=>e.date===wanted)??expiries[0];
  const base={expiry:chosen.date,lot:chosen.lot,expiries:expiries.slice(0,12).map(e=>e.date),open:marketOpen(),received:Date.now()};
  if(!live){
   const q=await latest(null),daily=await candles(null,'1day');
   // The demo series trades near ₹100; scale it to look like the index.
   const scale=25000/daily.at(-1).close,spot=Math.round(q.price*scale*20)/20;
   return {...base,spot,changePct:q.changePct,rows:modelChain(spot,chosen.date,Date.now(),.13,30),simulated:true};
  }
  const [chain,index]=await Promise.all([niftyChain(chosen.date),match('NIFTY','NSE').then(quote).catch(()=>null)]);
  const spot=number(chain.underlying_ltp)??index?.price;
  const all=Object.entries(chain.strikes??{}).map(([k,v])=>({strike:Number(k),CE:side(Number(k),'CE',v.CE,spot,chosen.date),PE:side(Number(k),'PE',v.PE,spot,chosen.date)})).sort((a,b)=>a.strike-b.strike);
  if(!all.length)throw Error('Groww returned an empty option chain.');
  // Extra strikes beyond the 15 shown, so paper positions keep a price when the index moves.
  const rows=all.filter(r=>Math.abs(r.strike-spot)<=STEP*30.5);
  return {...base,spot,changePct:index?.changePct??null,rows,simulated:false};
}
