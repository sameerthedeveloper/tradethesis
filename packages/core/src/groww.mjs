import {createHmac} from 'node:crypto';
import {ist} from './engine.mjs';
const dayMs=86400000;
const env=k=>process.env[k]?.trim();
const totpReady=()=>!!(env('GROWW_TOTP_TOKEN')&&env('GROWW_TOTP_SECRET'));
// RFC 6238: SHA-1, 30 second step, 6 digits.
export function totp(secret,now=Date.now()){
 const chars=secret.toUpperCase().replace(/[\s=-]/g,'');
 if(!/^[A-Z2-7]+$/.test(chars))throw Error('GROWW_TOTP_SECRET is not valid base32.');
 const bits=[...chars].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from((bits.match(/.{8}/g)??[]).map(b=>parseInt(b,2)));
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(now/30000)));
 const h=createHmac('sha1',key).update(counter).digest(),o=h[h.length-1]&15;
 return String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,'0');
}
// Groww access tokens expire daily at 06:00 IST (00:30 UTC).
const nextExpiry=now=>{const reset=1800000;return Math.floor((now-reset)/dayMs+1)*dayMs+reset;};
let session=null;
async function requestToken(){
 let response;try{response=await fetch('https://api.groww.in/v1/token/api/access',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+env('GROWW_TOTP_TOKEN'),'X-API-VERSION':'1.0'},body:JSON.stringify({key_type:'totp',totp:totp(env('GROWW_TOTP_SECRET'))}),signal:AbortSignal.timeout(15000),redirect:'error'});}catch(e){if(e.message.startsWith('GROWW_'))throw e;throw Error('Could not reach Groww. Check server connectivity.');}
 if(!response.ok)throw Error('Groww TOTP login returned HTTP '+response.status+' (check TOTP token, secret and system clock)');
 const body=await response.json(),value=body.token??body.payload?.token;
 if(!value)throw Error('Groww TOTP login did not return an access token');
 return value;
}
// TOTP credentials take priority; GROWW_ACCESS_TOKEN remains as a manual fallback.
async function token(){
 if(!totpReady())return env('GROWW_ACCESS_TOKEN');
 if(!session||session.until<=Date.now()){
  const next={until:nextExpiry(Date.now())};
  next.promise=requestToken().catch(e=>{if(session===next)session=null;throw e});
  session=next;
 }
 return session.promise;
}
const cache=new Map();
function remember(k,ms,f){const now=Date.now(),old=cache.get(k);if(old&&old.until>now)return old.promise;const promise=f().catch(e=>{cache.delete(k);throw e});cache.set(k,{until:now+ms,promise});if(cache.size>80)cache.delete(cache.keys().next().value);return promise;}
export const growwEnabled=()=>totpReady()||!!env('GROWW_ACCESS_TOKEN');
async function api(path,query,retry=true){
 if(!growwEnabled())throw Error('Set GROWW_TOTP_TOKEN and GROWW_TOTP_SECRET privately in the server environment.');
 const used=session,access=await token(),current=session;
 let response;try{response=await fetch('https://api.groww.in'+path+'?'+new URLSearchParams(query),{headers:{Accept:'application/json',Authorization:'Bearer '+access,'X-API-VERSION':'1.0'},signal:AbortSignal.timeout(15000),redirect:'error'});}catch{throw Error('Could not reach Groww. Check server connectivity.');}
 // A cached token can be revoked early: log in again once.
 if(response.status===401&&retry&&totpReady()&&used&&used===current){if(session===current)session=null;return api(path,query,false);}
 if(response.status===429&&retry){await new Promise(r=>setTimeout(r,1500));return api(path,query,false);}
 if(!response.ok)throw Error('Groww returned HTTP '+response.status+(response.status===401?' (check token expiry)':''));
 const body=await response.json();if(body.status!=='SUCCESS'||!body.payload)throw Error('Groww did not return data');return body.payload;
}
// Sends one request that changes something (an order). It is never repeated on its own: a retry could buy twice.
export async function post(path,body){
 if(!growwEnabled())throw Error('Set GROWW_TOTP_TOKEN and GROWW_TOTP_SECRET privately in the server environment.');
 const access=await token();
 let response;try{response=await fetch('https://api.groww.in'+path,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+access,'X-API-VERSION':'1.0'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:'error'});}catch{throw Error('Could not confirm the request reached Groww.');}
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.status!=='SUCCESS')throw Error('Groww refused the order (HTTP '+response.status+')'+(data.error?.message?': '+String(data.error.message).slice(0,160):''));
 return data.payload;
}
export const get=(path,query={})=>api(path,query);
export function csvLine(s){return [...s.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m=>m[1]?.replaceAll('""','"')??m[2]);}
export async function instruments(){
 return remember('instrument-master',3600000,async()=>{
  const r=await fetch('https://growwapi-assets.groww.in/instruments/instrument.csv',{signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!r.ok)throw Error('Groww instrument master unavailable');
  const lines=(await r.text()).trim().split(/\r?\n/),h=csvLine(lines.shift());
  const ks=['exchange','segment','trading_symbol','groww_symbol','name'],is=ks.map(k=>h.indexOf(k));if(is.some(i=>i<0))throw Error('Unexpected Groww instrument schema');
  return lines.filter(s=>s.includes(',CASH,')).flatMap(s=>{const a=csvLine(s);const v=Object.fromEntries(ks.map((k,i)=>[k,a[is[i]]]));return ['NSE','BSE'].includes(v.exchange)&&v.segment==='CASH'&&v.trading_symbol&&v.groww_symbol?[v]:[];});
 });
}
export async function match(symbol,exchange){const i=(await instruments()).find(i=>i.exchange===exchange&&i.trading_symbol===symbol);if(!i)throw Error('No exact '+exchange+' cash symbol; use Symbol Search.');return i;}
// Groww sends ohlc as an object, or as text like "{open: 1,high: 2,low: 0.5,close: 1.5}".
export function readOhlc(o){
 if(typeof o==='string')o=Object.fromEntries([...o.matchAll(/(open|high|low|close)\s*:\s*([\d.]+)/g)].map(m=>[m[1],Number(m[2])]));
 return {open:o?.open??null,high:o?.high??null,low:o?.low??null};
}
export function shapeQuote(q){
 const price=q.last_price??q.ltp??null,change=q.day_change??null;
 return {price,asOf:q.last_trade_time??null,received:Date.now(),source:'Groww quote snapshot',
  change,changePct:q.day_change_perc??null,prevClose:price!=null&&change!=null?price-change:null,...readOhlc(q.ohlc),
  volume:q.volume??null,high52:q.week_52_high??null,low52:q.week_52_low??null};
}
export async function quote(i){return shapeQuote(await remember('quote:'+i.groww_symbol,3000,()=>api('/v1/live-data/quote',{exchange:i.exchange,segment:'CASH',trading_symbol:i.trading_symbol})));}
// Drop pre-open candles (09:00-09:14 IST) and any candle with a missing price, such as special-session auctions.
export const inSession=r=>!(Array.isArray(r)&&(/[T ]09:(?:0\d|1[0-4])/.test(r[0])||r.slice(1,5).some(x=>x===null)));
// Groww reports null volume for candles without it; count that as zero.
export const noVolume=r=>Array.isArray(r)&&r[5]===null?r.with(5,0):r;
// Groww daily candles can arrive without an open. Estimate it as the previous close, kept inside the day's range.
export function fillOpen(rows){
 let previous=null;
 return rows.flatMap(r=>{
  const [,open,high,low,close]=r;
  if([high,low,close].some(x=>x===null))return [];
  const filled=open??Math.min(high,Math.max(low,previous??close));previous=close;
  return [r.with(1,filled)];
 });
}
// Groww occasionally sends an impossible wick (RELIANCE high of 1,42,450 on a 1,400 day).
// A high or low more than 35% beyond both open and close is cut back to them.
export function trimSpike(r){
 if(!Array.isArray(r))return r;
 const [,open,high,low,close]=r,top=Math.max(open,close),bottom=Math.min(open,close);
 return high>top*1.35||low<bottom*.65?r.with(2,high>top*1.35?top:high).with(3,low<bottom*.65?bottom:low):r;
}
export async function history(i,from,to,interval,ttl=5*60000){
 const span=interval==='5minute'?28:175, extra=interval==='1day'?48:0;
 const start=Date.parse(from+'T00:00:00Z')-extra*dayMs,end=Date.parse(to+'T00:00:00Z');
 return remember([i.groww_symbol,from,to,interval].join(':'),ttl,async()=>{
  const rows=[];for(let at=start;at<=end;at+=span*dayMs){
   const last=Math.min(end,at+(span-1)*dayMs);
   const payload=await api('/v1/historical/candles',{exchange:i.exchange,segment:'CASH',groww_symbol:i.groww_symbol,start_time:ist(at).slice(0,10)+' 09:15:00',end_time:ist(last).slice(0,10)+' 15:30:00',candle_interval:interval});
   if(!Array.isArray(payload.candles))throw Error('Unexpected Groww candle response'); rows.push(...(interval==='1day'?fillOpen(payload.candles):payload.candles.filter(inSession)).map(noVolume).map(trimSpike));
  }return rows;
 });
}

// ---- Nifty options (read only) ----
// Live expiries and lot size come from Groww's instrument file, so they never go stale in the code.
export async function niftyContracts(){
 return remember('nifty-contracts',3600000,async()=>{
  const r=await fetch('https://growwapi-assets.groww.in/instruments/instrument.csv',{signal:AbortSignal.timeout(30000),redirect:'error'});
  if(!r.ok)throw Error('Groww instrument master unavailable');
  const lines=(await r.text()).split(/\r?\n/),h=csvLine(lines.shift()),col=k=>h.indexOf(k);
  const [segment,exchange,under,expiry,lot,type]=['segment','exchange','underlying_symbol','expiry_date','lot_size','instrument_type'].map(col);
  if([segment,exchange,under,expiry,lot,type].some(i=>i<0))throw Error('Unexpected Groww instrument schema');
  const lots=new Map();
  for(const line of lines){
   if(!line.includes(',NIFTY,'))continue;
   const a=csvLine(line);
   if(a[exchange]==='NSE'&&a[segment]==='FNO'&&a[under]==='NIFTY'&&(a[type]==='CE'||a[type]==='PE'))lots.set(a[expiry],Number(a[lot]));
  }
  const today=ist(Date.now()).slice(0,10);
  return [...lots].filter(([d])=>d>=today).sort(([a],[b])=>a.localeCompare(b)).map(([date,size])=>({date,lot:size}));
 });
}
export async function niftyChain(expiry){
 return remember('chain:'+expiry,3000,()=>api('/v1/option-chain/exchange/NSE/underlying/NIFTY',{expiry_date:expiry}));
}
export async function niftyExpiries(year){
 return remember('expiries:'+year,3600000,async()=>{
  const p=await api('/v1/historical/expiries',{exchange:'NSE',underlying_symbol:'NIFTY',year:String(year)});
  const list=Array.isArray(p)?p:p.expiries;
  if(!Array.isArray(list))throw Error('Unexpected Groww expiry response');
  return [...list].sort();
 });
}
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const optionSymbol=(expiry,strike,type)=>`NSE-NIFTY-${expiry.slice(8)}${months[Number(expiry.slice(5,7))-1]}${expiry.slice(2,4)}-${strike}-${type}`;
export async function optionDay(symbol,date,interval){
 return remember(['option',symbol,date,interval].join(':'),60000,async()=>{
  const p=await api('/v1/historical/candles',{exchange:'NSE',segment:'FNO',groww_symbol:symbol,start_time:date+' 09:15:00',end_time:date+' 15:30:00',candle_interval:interval});
  if(!Array.isArray(p.candles))throw Error('Unexpected Groww candle response');
  return p.candles.filter(inSession).map(r=>noVolume(r.slice(0,6)));
 });
}
