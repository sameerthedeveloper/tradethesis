// The live desk: market hours, a simulated quote for demo mode, the facts sent to the AI, and a check on what comes back.
// No server imports, so the browser can use the market-hours and candle helpers.
import {sma,rsi,macd,vwap} from './indicators.mjs';

const IST=19800;
// NSE trades 09:15–15:30 IST on weekdays. Exchange holidays are not known here.
export function marketOpen(now=Date.now()){
 const d=new Date(now+IST*1000),minute=d.getUTCHours()*60+d.getUTCMinutes();
 return d.getUTCDay()%6!==0&&minute>=555&&minute<930;
}

// Without Groww credentials the price wanders around the last synthetic close. Always labelled as simulated.
export function demoQuote(daily,now=Date.now()){
 const last=daily.at(-1),prev=daily.at(-2)??last,t=now/1000;
 const price=+(last.close*(1+.004*Math.sin(t/41)+.0016*Math.sin(t/7)+.0006*Math.sin(t/1.7))).toFixed(2);
 const year=daily.slice(-250);
 return {price,asOf:now,received:now,source:'Simulated demo price',simulated:true,
  change:price-prev.close,changePct:(price/prev.close-1)*100,prevClose:prev.close,
  open:last.open,high:Math.max(last.high,price),low:Math.min(last.low,price),volume:last.volume,
  high52:Math.max(...year.map(b=>b.high),price),low52:Math.min(...year.map(b=>b.low),price)};
}

// The latest session's candles. Times are IST wall-clock seconds, as /api/candles returns them.
export function lastSession(bars){
 if(!bars.length)return [];
 const day=Math.floor(bars.at(-1).time/86400);
 return bars.filter(b=>Math.floor(b.time/86400)===day);
}
// The simulated market closes a candle every 20 seconds, so each one can be watched forming.
export const DEMO_CANDLE=20000;
// Folds a live price into 5-minute candles. A tick from outside market hours changes nothing.
export function addTick(bars,quote){
 const last=bars.at(-1);
 if(!last||!Number.isFinite(quote?.price))return bars;
 const {price}=quote,stretch=b=>({...b,close:price,high:Math.max(b.high,price),low:Math.min(b.low,price)});
 const start=time=>({time,open:price,high:price,low:price,close:price,volume:0});
 if(quote.simulated){
  if(!last.born)return [...bars.slice(0,-1),{...stretch(last),born:quote.received}];
  if(quote.received-last.born<DEMO_CANDLE)return [...bars.slice(0,-1),stretch(last)];
  // Made-up volume, steady for a given candle.
  const volume=Math.round(2000+(last.time/300%17)*450);
  return [...bars,{...start(last.time+300),open:last.close,high:Math.max(last.close,price),low:Math.min(last.close,price),volume,born:quote.received}];
 }
 if(!marketOpen(quote.received))return bars;
 const time=Math.floor((quote.received/1000+IST)/300)*300;
 if(time<last.time)return bars;
 if(time===last.time)return [...bars.slice(0,-1),stretch(last)];
 return Math.floor(time/86400)===Math.floor(last.time/86400)?[...bars,start(time)]:[start(time)];
}
// Fetched candles can be a few minutes old. They never erase what the live price has since added.
export function mergeBars(old,fresh){
 if(!old?.length||!fresh.length)return fresh;
 const end=fresh.at(-1).time;
 if(Math.floor(old.at(-1).time/86400)>Math.floor(end/86400))return old;
 const seen=old.find(b=>b.time===end);
 const tail=seen?{...fresh.at(-1),high:Math.max(seen.high,fresh.at(-1).high),low:Math.min(seen.low,fresh.at(-1).low),close:seen.close,volume:Math.max(seen.volume,fresh.at(-1).volume),born:seen.born}:fresh.at(-1);
 return [...fresh.slice(0,-1),tail,...old.filter(b=>b.time>end)];
}
// Milliseconds until the newest candle closes; 0 when it already has.
export function closesIn(bar,{simulated,now=Date.now()}={}){
 if(!bar)return 0;
 if(simulated)return bar.born?Math.max(0,bar.born+DEMO_CANDLE-now):DEMO_CANDLE;
 return marketOpen(now)?Math.max(0,(bar.time+300-IST)*1000-now):0;
}

// What one candle says, worked out on the spot from its shape and the candles before it.
export function readCandle(bars,i=bars.length-1){
 const b=bars[i],before=bars[i-1],size=b.high-b.low,body=Math.abs(b.close-b.open),up=b.close>b.open;
 const top=size?(b.high-Math.max(b.open,b.close))/size:0,bottom=size?(Math.min(b.open,b.close)-b.low)/size:0,solid=size?body/size:0;
 const engulfs=before&&body>Math.abs(before.close-before.open)&&up!==(before.close>before.open)&&Math.max(b.open,b.close)>=Math.max(before.open,before.close)&&Math.min(b.open,b.close)<=Math.min(before.open,before.close);
 let shape,sentiment,meaning;
 if(!size)[shape,sentiment,meaning]=['Flat','neutral','Price did not move.'];
 else if(engulfs)[shape,sentiment,meaning]=up?['Bullish engulfing','positive','Buyers took back the whole previous candle.']:['Bearish engulfing','negative','Sellers took back the whole previous candle.'];
 else if(bottom>.55&&top<.2)[shape,sentiment,meaning]=['Hammer','positive','Sellers pushed down, buyers pushed it back up.'];
 else if(top>.55&&bottom<.2)[shape,sentiment,meaning]=['Shooting star','negative','Buyers pushed up, sellers pushed it back down.'];
 else if(solid<.15)[shape,sentiment,meaning]=['Doji','neutral','Neither side won.'];
 else if(solid>.7)[shape,sentiment,meaning]=up?['Strong green','positive','Buyers were in control from open to close.']:['Strong red','negative','Sellers were in control from open to close.'];
 else [shape,sentiment,meaning]=up?['Green','positive','Closed higher than it opened.']:['Red','negative','Closed lower than it opened.'];
 const tags=[],earlier=bars.slice(Math.max(0,i-20),i);
 if(earlier.length>=3){
  if(b.close>Math.max(...earlier.map(x=>x.high)))tags.push('breaks recent high');
  if(b.close<Math.min(...earlier.map(x=>x.low)))tags.push('breaks recent low');
  const volumes=earlier.map(x=>x.volume).filter(v=>v>0),usual=volumes.reduce((a,v)=>a+v,0)/volumes.length;
  // Candles built from live prices alone have no volume, so nothing is claimed about it.
  if(b.volume>0&&usual>0){const x=b.volume/usual;if(x>=1.8)tags.push(x.toFixed(1)+'× usual volume');else if(x<=.5)tags.push('thin volume');}
 }
 const average=vwap(bars.slice(0,i+1)).at(-1),prior=i?vwap(bars.slice(0,i)).at(-1):null;
 if(average!=null&&prior!=null&&(before.close>prior)!==(b.close>average))tags.push(b.close>average?'crosses above VWAP':'drops below VWAP');
 return {shape,sentiment,meaning,tags,changePct:(b.close/(before?.close??b.open)-1)*100};
}

// Candles sent by the browser, checked. A whole session is at most 75; the AI sees the last 24.
export function cleanBars(list){
 const bars=(Array.isArray(list)?list:[]).slice(-80).map(b=>({time:Number(b?.time),open:Number(b?.open),high:Number(b?.high),low:Number(b?.low),close:Number(b?.close),volume:Number(b?.volume)||0}));
 if(bars.length<2||!bars.every(b=>[b.time,b.open,b.high,b.low,b.close].every(n=>Number.isFinite(n)&&n>0)))throw Error('Not enough candles to read.');
 return bars;
}
export function candleFacts(symbol,bars,simulated,skills=[]){
 const row=b=>[new Date(b.time*1000).toISOString().slice(11,16),round(b.open),round(b.high),round(b.low),round(b.close),b.volume||null];
 const {shape,tags}=readCandle(bars);
 return {symbol,data:simulated?'SYNTHETIC demo data':'Groww 5-minute candles',columns:'time,open,high,low,close,volume',earlier:bars.slice(-24,-1).map(row),candle:row(bars.at(-1)),shape,notes:tags,vwap:round(vwap(bars).at(-1)),skills:skills.map(s=>`${s.label} [${s.sentiment}]: ${s.title}. ${s.why}`)};
}
export function cleanNote(d){
 if(!tones.has(d?.sentiment)||!text(d.note,1))throw Error('The AI sent an answer this app could not read.');
 return {sentiment:d.sentiment,note:text(d.note,420)};
}

const round=n=>Number.isFinite(n)?Math.round(n*100)/100:null;
// Everything the AI is allowed to talk about, in as few tokens as will do.
export function marketFacts({symbol,name,quote,daily,intraday=[],headlines=[],simulated=false}){
 const closes=daily.map(b=>b.close),price=quote?.price??closes.at(-1);
 const since=n=>closes.length>n?round((price/closes.at(-1-n)-1)*100):null;
 const year=daily.slice(-250),recent=daily.slice(-20),session=lastSession(intraday);
 const ranges=daily.slice(-15).map((b,i,a)=>i?Math.max(b.high-b.low,Math.abs(b.high-a[i-1].close),Math.abs(b.low-a[i-1].close)):null).filter(Number.isFinite);
 const mean=v=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
 return {
  symbol,name,data:simulated?'SYNTHETIC demo data, not real prices':'Groww',marketOpen:marketOpen(),
  price:round(price),todayChangePct:round(quote?.changePct),
  today:{open:round(quote?.open),high:round(quote?.high),low:round(quote?.low),vwap:session.length?round(vwap(session).at(-1)):null},
  changePct:{week:since(5),month:since(21),sixMonths:since(126),year:since(250)},
  range52w:{high:round(Math.max(...year.map(b=>b.high))),low:round(Math.min(...year.map(b=>b.low)))},
  averages:{sma20:round(sma(closes,20).at(-1)),sma50:round(sma(closes,50).at(-1)),sma200:round(sma(closes,200).at(-1))},
  rsi14:round(rsi(closes).at(-1)),macdHistogram:round(macd(closes).histogram.at(-1)),
  averageDailyRange:round(mean(ranges)),
  volumeVs20DayAverage:round(daily.at(-1).volume/mean(recent.map(b=>b.volume))),
  last20Days:recent.map(b=>[new Date(b.time*1000).toISOString().slice(5,10),round(b.low),round(b.high),round(b.close)]),
  headlines:headlines.slice(0,8)
 };
}

const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const moods=new Set(['bullish','neutral','bearish']);
const tones=new Set(['positive','neutral','negative']);
const sure=new Set(['low','medium','high']);
// The AI's answer is untrusted: keep only the expected fields, and only price levels on the right side of the price.
export function cleanRead(d,price){
 if(!d||!moods.has(d.stance)||!text(d.headline,1))throw Error('The AI sent an answer this app could not read. Try again.');
 const level=(v,ok)=>{const n=Number(v);return Number.isFinite(n)&&n>price*.5&&n<price*1.5&&ok(n)?n:null;};
 return {
  stance:d.stance,confidence:sure.has(d.confidence)?d.confidence:'low',
  headline:text(d.headline,140),summary:text(d.summary,700),
  signals:(Array.isArray(d.signals)?d.signals:[]).filter(s=>tones.has(s?.sentiment)&&text(s.title,1)).slice(0,5).map(s=>({sentiment:s.sentiment,title:text(s.title,70),why:text(s.why,220)})),
  support:level(d.support,n=>n<=price),resistance:level(d.resistance,n=>n>=price),
  risks:(Array.isArray(d.risks)?d.risks:[]).map(r=>text(r,200)).filter(Boolean).slice(0,3),
  watch:text(d.watch,240),answer:text(d.answer,900)
 };
}
