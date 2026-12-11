// Loads one NSE stock's candles and latest price, from Groww or the labelled demo data.
import {history,growwEnabled,match,quote} from '@tradethesis/core/groww.mjs';
import {normalize,ist} from '@tradethesis/core/engine.mjs';
import {adjustSplits} from '@tradethesis/core/library.mjs';
import {demoRows} from '@tradethesis/core/demo.mjs';
import {demoQuote} from '@tradethesis/core/live.mjs';

const iso=t=>new Date(t).toISOString().slice(0,10);
export function cleanSymbol(value){
 const symbol=String(value??'').trim().toUpperCase();
 if(!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol))throw Error('Enter an NSE symbol, for example RELIANCE.');
 return symbol;
}
export async function candles(instrument,interval,days){
 const today=ist(Date.now()).slice(0,10);
 const rows=instrument?await history(instrument,iso(Date.parse(today)-days*86400000),today,interval):demoRows(interval);
 return adjustSplits(normalize(rows)).bars.map(b=>{
  const time=(b.t+19800000)/1000;
  return {time:interval==='1day'?Math.floor(time/86400)*86400:time,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v};
 });
}
// null means demo mode: there are no credentials to look anything up with.
export const find=symbol=>growwEnabled()?match(symbol,'NSE'):Promise.resolve(null);
export const latest=async instrument=>instrument?quote(instrument):demoQuote(await candles(null,'1day'));
