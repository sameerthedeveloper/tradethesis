import {history,growwEnabled,match,quote,instruments} from '@tradethesis/core/groww.mjs';
import {normalize,ist} from '@tradethesis/core/engine.mjs';
import {adjustSplits} from '@tradethesis/core/library.mjs';
import {group,minutes,weeks} from '@tradethesis/core/indicators.mjs';
import {demoRows} from '@tradethesis/core/demo.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const dms=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
// timeframe: [Groww interval, days of history, how to join bars]
const frames={'5m':['5minute',28],'15m':['5minute',56,minutes(15)],'30m':['5minute',84,minutes(30)],'1h':['5minute',84,minutes(60)],'1D':['1day',365*3],'1W':['1day',365*5,weeks]};

// Widely traded names are suggested before obscure ones with similar spelling.
const popular=new Set('RELIANCE TCS HDFCBANK ICICIBANK INFY SBIN BHARTIARTL ITC LT HINDUNILVR KOTAKBANK AXISBANK BAJFINANCE MARUTI ASIANPAINT SUNPHARMA TITAN WIPRO HCLTECH TATASTEEL TATAMOTORS TATAPOWER ADANIENT ADANIPORTS NTPC ONGC POWERGRID COALINDIA ULTRACEMCO NESTLEIND TECHM JSWSTEEL HINDALCO CIPLA DRREDDY EICHERMOT HEROMOTOCO BRITANNIA GRASIM INDUSINDBK BAJAJFINSV APOLLOHOSP DIVISLAB BPCL IOC VEDL ZOMATO ETERNAL PAYTM IRCTC HAL BEL PNB BANKBARODA YESBANK IDEA SUZLON GOLDBEES NIFTYBEES'.split(' '));
// ?search=REL lists symbols, ?symbol=X&quote=1 is the live price, ?symbol=X&tf=1D is the chart.
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const q=new URL(req.url).searchParams;
  const search=q.get('search')?.trim().toUpperCase();
  if(search!=null){
   if(!search||!growwEnabled())return json({matches:[]});
   const nse=(await instruments()).filter(i=>i.exchange==='NSE');
   const rank=i=>i.trading_symbol===search?0:i.trading_symbol.startsWith(search)?1:i.name?.toUpperCase().includes(search)?2:3;
   return json({matches:nse.filter(i=>rank(i)<3).sort((a,b)=>rank(a)-rank(b)||popular.has(b.trading_symbol)-popular.has(a.trading_symbol)).slice(0,8).map(i=>({symbol:i.trading_symbol,name:i.name}))});
  }
  const symbol=(q.get('symbol')||'').trim().toUpperCase(),tf=q.get('tf')||'1D';
  if(!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol))throw Error('Enter an NSE symbol, for example RELIANCE.');
  if(!frames[tf])throw Error('Unknown timeframe.');
  const demo=!growwEnabled();
  if(q.get('quote')){
   if(demo)throw Error('Live prices need Groww credentials.');
   return json(await quote(await match(symbol,'NSE')));
  }
  const [interval,days,key]=frames[tf],today=ist(Date.now()).slice(0,10);
  const rows=demo?demoRows(interval):await history(await match(symbol,'NSE'),iso(Date.parse(today)-days*dms),today,interval);
  const {bars,splits}=adjustSplits(normalize(rows));
  let out=bars.map(b=>({time:(b.t+19800000)/1000,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v}));
  // Daily bars sit at midnight so a date reads as that date.
  if(interval==='1day')out=out.map(b=>({...b,time:Math.floor(b.time/86400)*86400}));
  if(key)out=group(out,key);
  if(!out.length)throw Error('No candles for '+symbol+' in this period.');
  return json({symbol,tf,bars:out,splits,source:demo?'Synthetic demo data':'Groww'});
 }catch(e){return json({error:e.message||'Could not load the chart.'},400);}
}
