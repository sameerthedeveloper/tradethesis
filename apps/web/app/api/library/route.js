import {catalog,run,adjustSplits} from '@tradethesis/core/library.mjs';
import {history,growwEnabled,match} from '@tradethesis/core/groww.mjs';
import {normalize,ist} from '@tradethesis/core/engine.mjs';
import {ruleStats,optimize} from '@tradethesis/core/coach.mjs';
import {group,minutes} from '@tradethesis/core/indicators.mjs';
import {customStrategy} from '@tradethesis/core/custom.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const maxDuration=60;
export const dynamic='force-dynamic';
const dms=86400000,iso=t=>new Date(t).toISOString().slice(0,10);

export function GET(req){return allowed(req)?json({strategies:catalog()}):json({error:'Sign in required.'},403);}
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const x=await input(req),symbol=String(x.symbol||'').trim().toUpperCase(),capital=Number(x.capital),years=Number(x.years);
  const custom=x.spec?customStrategy(x.spec):null,stopPct=custom?custom.spec.stopPct:Number(x.stopPct)||0,targetPct=custom?.spec.targetPct??0;
  if(!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol))throw Error('Enter an NSE symbol, for example RELIANCE.');
  if(!(capital>=100&&capital<=1e9))throw Error('Capital must be between ₹100 and ₹100 crore.');
  const interval=x.interval??'1D',intraday=interval!=='1D',days=Number(x.days);
  if(!['1D','5m','15m','30m'].includes(interval)||(intraday?![30,60,90].includes(days):![1,2,3,5].includes(years))||stopPct<0||stopPct>50)throw Error('Invalid test settings.');
  if(!growwEnabled())throw Error('The library needs Groww data. Add your Groww credentials to .env.local.');
  const today=ist(Date.now()).slice(0,10),from=iso(Date.parse(today)-(intraday?days:years*365)*dms);
  // Extra history in front so long averages are ready on the first test day.
  const rows=await history(await match(symbol,'NSE'),iso(Date.parse(from)-(intraday?15:430)*dms),today,intraday?'5minute':'1day');
  // Only finished candles are traded on.
  let bars=normalize(rows).filter(b=>Date.now()-b.t>=(intraday?300000:dms));
  if(intraday&&interval!=='5m'){
   const size=Number.parseInt(interval);
   bars=group(bars.map(b=>({t:b.t,time:(b.t+19800000)/1000,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v})),minutes(size))
    .map(b=>({t:b.t,o:b.open,h:b.high,l:b.low,c:b.close,v:b.volume})).filter(b=>Date.now()-b.t>=size*60000);
  }
  const adjusted=adjustSplits(bars);
  if(custom&&x.action==='optimize')return json(optimize(adjusted.bars,custom.spec,{from,capital,intraday}));
  const result=run(adjusted.bars,custom??x.id,{params:x.params,capital,stopPct,targetPct,from,intraday});
  return json({symbol,interval,...(custom?{coach:ruleStats(adjusted.bars,custom.spec,result.from)}:{}),...result,splits:adjusted.splits.filter(s=>s.date>=result.from)});
 }catch(e){return json({error:e.message||'Unable to run strategy.'},400);}
}
