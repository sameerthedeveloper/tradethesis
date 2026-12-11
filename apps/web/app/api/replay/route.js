import {growwEnabled,match,history,niftyExpiries,optionSymbol,optionDay} from '@tradethesis/core/groww.mjs';
import {normalize,ist} from '@tradethesis/core/engine.mjs';
import {demoRows} from '@tradethesis/core/demo.mjs';
import {priceOption,yearsLeft,STEP,LOT} from '@tradethesis/core/options.mjs';
import {cleanSymbol} from '../../../lib/market.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const maxDuration=60;
export const dynamic='force-dynamic';
const dms=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
const shape=rows=>normalize(rows).map(b=>({time:(b.t+19800000)/1000,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v}));
const dateOf=bar=>iso(bar.time*1000);

// One trading day plus the session before it, so the chart does not start empty.
async function day(symbol,wanted,interval){
 const live=growwEnabled(),instrument=live?await match(symbol,'NSE'):null;
 const today=ist(Date.now()).slice(0,10),end=wanted&&wanted!=='random'?wanted:today;
 const back=wanted==='random'?55:10;
 let all=shape(live?await history(instrument,iso(Date.parse(end)-back*dms),end,'5minute'):demoRows('5minute'));
 const dates=[...new Set(all.map(dateOf))];
 let date;
 if(wanted==='random'){const past=dates.slice(1).filter(d=>d<today);date=past[Math.floor(Math.random()*past.length)];}
 else if(wanted){date=dates.includes(wanted)?wanted:null;if(!date)throw Error('The market was closed on '+wanted+', or there is no data for it.');}
 else date=dates.filter(d=>d<today).at(-1);
 if(!date)throw Error('No past session to replay for '+symbol+'.');
 const before=dates[dates.indexOf(date)-1];
 let bars=all.filter(b=>dateOf(b)===date),context=all.filter(b=>dateOf(b)===before);
 if(interval==='1minute'){
  if(!live)throw Error('One-minute replay needs Groww data. Use 5 minutes in demo mode.');
  bars=shape(await history(instrument,date,date,'1minute')).filter(b=>dateOf(b)===date);context=[];
 }
 return {date,bars,context,simulated:!live};
}
// The nearest Nifty expiry on or after that day.
async function expiryFor(date){
 if(growwEnabled()){
  try{
   const year=Number(date.slice(0,4));
   const found=[...await niftyExpiries(year),...(date.slice(5,7)==='12'?await niftyExpiries(year+1).catch(()=>[]):[])].find(d=>d>=date);
   if(found)return found;
  }catch{}
 }
 let t=Date.parse(date);while(new Date(t).getUTCDay()!==2)t+=dms;
 return iso(t);
}
// GET ?symbol=TCS&date=YYYY-MM-DD|random&interval=5minute        a stock or NIFTY
// GET ?option=CE&strike=25000&date=YYYY-MM-DD&interval=5minute   a Nifty option on that day
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const q=new URL(req.url).searchParams,wanted=q.get('date'),interval=q.get('interval')==='1minute'?'1minute':'5minute';
  if(wanted&&wanted!=='random'&&!/^\d{4}-\d{2}-\d{2}$/.test(wanted))throw Error('Pick a date.');
  const type=q.get('option');
  if(!type){
   const symbol=cleanSymbol(q.get('symbol'));
   return json({symbol,kind:symbol==='NIFTY'?'index':'stock',lot:symbol==='NIFTY'?LOT:1,...await day(symbol,wanted,interval)});
  }
  const strike=Number(q.get('strike'));
  if(!['CE','PE'].includes(type)||!Number.isInteger(strike)||strike%STEP||strike<1000||strike>100000||!wanted||wanted==='random')throw Error('Pick a date, a strike and call or put.');
  const expiry=await expiryFor(wanted),symbol=`NIFTY ${strike} ${type}`,base={symbol,kind:'option',type,strike,expiry,lot:LOT,date:wanted};
  if(growwEnabled()){
   try{
    const bars=shape(await optionDay(optionSymbol(expiry,strike,type),wanted,interval)).filter(b=>dateOf(b)===wanted);
    if(bars.length>5)return json({...base,bars,context:[],modelled:false});
   }catch{}
  }
  // No traded prices for this contract: work them out from the index, and say so.
  const index=await day('NIFTY',wanted,interval),scale=index.simulated?25000/index.bars[0].open:1;
  const at=(spot,time)=>Math.max(.05,Math.round(priceOption(type,spot*scale,strike,yearsLeft(expiry,time*1000-19800000),.13).price*20)/20);
  const bars=index.bars.map(b=>{
   const a=at(b.high,b.time),z=at(b.low,b.time);
   return {time:b.time,open:at(b.open,b.time),high:Math.max(a,z),low:Math.min(a,z),close:at(b.close,b.time),volume:0};
  });
  return json({...base,bars,context:[],modelled:true});
 }catch(e){return json({error:e.message||'Could not load that day.'},400);}
}
