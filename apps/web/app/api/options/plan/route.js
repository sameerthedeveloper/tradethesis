import {claudeOptions,claudeAvailable,withTerse} from '@tradethesis/core/claude.mjs';
import {chainStats,expiryTime,STEP} from '@tradethesis/core/options.mjs';
import {cleanPlan,cleanAdvice} from '@tradethesis/core/optionai.mjs';
import {marketFacts} from '@tradethesis/core/live.mjs';
import {pages} from '@tradethesis/core/brain.mjs';
import {aiName} from '@tradethesis/core/ai.mjs';
import {loadChain} from '../../../../lib/niftychain.mjs';
import {find,candles,latest} from '../../../../lib/market.mjs';
import {allowed,json,input} from '../../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=180;

const round=v=>typeof v==='number'?Math.round(v*100)/100:v;
// What the index itself has been doing. Helpful, but a plan can be made without it.
async function indexFacts(simulated){
 try{
  const instrument=simulated?null:await find('NIFTY');
  const [daily,intraday,quote]=await Promise.all([candles(instrument,'1day',200),candles(instrument,'5minute',5),latest(instrument)]);
  return marketFacts({symbol:'NIFTY',name:'Nifty 50 index',quote,daily,intraday,headlines:[],simulated});
 }catch{return null;}
}
// POST {mode:'ideas'|'review'|'exit', expiry, view?, hold?, legs?, positions?, terse?}
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const body=await input(req,6000),mode=['ideas','review','exit'].includes(body.mode)?body.mode:'ideas';
  if(!claudeAvailable())throw Error('No AI is available. Install Claude Code and sign in, or switch it on in Settings.');
  const chain=await loadChain(String(body.expiry??'')),{rows,spot,lot,expiry}=chain,stats=chainStats(rows,spot);
  const facts={
   now:new Date(Date.now()+19800000).toISOString().slice(0,16)+' IST',marketOpen:chain.open,synthetic:chain.simulated,
   nifty:spot,changeTodayPct:round(chain.changePct),expiry,daysLeft:round(Math.max(0,(expiryTime(expiry)-Date.now())/86400000)),lotSize:lot,
   stats:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,round(v)])),
   chain:rows.filter(r=>Math.abs(r.strike-stats.atm)<=STEP*10).map(r=>({strike:r.strike,...Object.fromEntries(['CE','PE'].map(t=>[t,r[t]&&{price:r[t].ltp,oi:r[t].oi,iv:round(r[t].iv),delta:round(r[t].delta),theta:round(r[t].theta)}]))})),
   index:await indexFacts(chain.simulated)
  };
  let own=null,held=[];
  if(mode==='ideas')facts.request={view:['up','down','flat','big'].includes(body.view)?{up:'expects Nifty to rise',down:'expects Nifty to fall',flat:'expects Nifty to stay in a range',big:'expects a large move either way'}[body.view]:'no view: judge from the data',hold:body.hold==='today'?'close the trade today before 15:15':'may hold until expiry'};
  if(mode==='review'){
   own=(Array.isArray(body.legs)?body.legs:[]).slice(0,6).map(l=>({type:l?.type,strike:Number(l?.strike),side:l?.side===-1?-1:1,lots:Math.max(1,Math.min(50,Math.floor(l?.lots)||1))}));
   if(!own.length||own.some(l=>!rows.some(r=>r.strike===l.strike&&r[l.type]?.ltp>0)))throw Error('Put a trade on the bench first.');
   facts.position=own.map(l=>({side:l.side>0?'buy':'sell',lots:l.lots,strike:l.strike,type:l.type,price:rows.find(r=>r.strike===l.strike)[l.type].ltp}));
  }
  if(mode==='exit'){
   held=(Array.isArray(body.positions)?body.positions:[]).slice(0,12).map(p=>({symbol:String(p?.symbol??'').slice(0,40),qty:Number(p?.qty)||0,entry:Number(p?.avg)||0,strike:Number(p?.strike),type:p?.type==='PE'?'PE':'CE',expiry:String(p?.expiry??'').slice(0,10)}));
   if(!held.length)throw Error('There are no open positions.');
   // Prices for other expiries come from their own chains.
   const chains={[expiry]:rows};
   for(const e of new Set(held.map(p=>p.expiry)))chains[e]??=(await loadChain(e)).rows;
   facts.positions=held.map(p=>({...p,priceNow:chains[p.expiry]?.find(r=>r.strike===p.strike)?.[p.type]?.ltp??null}));
  }
  const notes=await pages(mode==='exit'?['options-position-management','money-management']:['implied-volatility','money-management']).catch(()=>[]);
  const reply=await withTerse(body.terse,()=>claudeOptions(mode,facts,notes));
  const base={mode,expiry,spot,read:String(reply.read??'').slice(0,500),at:Date.now(),by:aiName(),simulated:chain.simulated,open:chain.open};
  if(mode==='exit')return json({...base,advice:cleanAdvice(reply,held.map(p=>p.symbol))});
  const offered=(Array.isArray(reply.plans)?reply.plans:[]).slice(0,mode==='review'?1:3);
  const plans=offered.map(p=>cleanPlan(p,rows,lot,own)).filter(Boolean);
  return json({...base,plans,dropped:offered.length-plans.length});
 }catch(e){return json({error:e.message||'Could not ask the AI.'},400);}
}
