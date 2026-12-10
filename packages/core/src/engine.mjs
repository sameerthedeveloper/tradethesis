import {createHash} from 'node:crypto';
export const presets={
 orbVolume:{name:'Volume-confirmed opening-range breakout',interval:'5minute',description:'Close above 09:15–09:30 IST range and session VWAP, on more volume than the prior three candles; midpoint stop, 2R target, same-session exit.'},
 orb:{name:'15-minute opening-range breakout',interval:'5minute',description:'Close above 09:15–09:30 IST range; midpoint stop, 1R target, same-session exit.'},
 breakout:{name:'20-day closing-high breakout',interval:'1day',description:'Close above the prior 20 closes; 2% stop, 4% target, 10-session time stop.'},
 prevHigh:{name:'Previous-session high breakout',interval:'5minute',description:'Close crosses the previous available 09:15–15:00 IST range high. 1R target; close at end of the selected window.'},
 vwap:{name:'Session VWAP reclaim',interval:'5minute',description:'Close crosses above volume-weighted session price. 1R target; close at end of the selected window.'},
 reclaim:{name:'20-day average reclaim',interval:'1day',description:'Close crosses above its 20-day average; 2% stop, 4% target, 10-session time stop.'}
};
export const ist=t=>new Date(t+19800000).toISOString().slice(0,16);
export function normalize(rows) {
 const seen=new Map(); for (const row of rows) {
  if(!Array.isArray(row)||row.length<6||row.slice(1,6).some(x=>x===null||x==='')) throw Error('Invalid OHLCV candle: '+JSON.stringify(row));
  const [x,...nums]=row; const t=typeof x==='number'?(x<1e12?x*1000:x):Date.parse(String(x).replace(' ','T')+(/(?:Z|[+-]\d\d:?\d\d)$/.test(x)?'':'+05:30'));
  const [o,h,l,c,v]=nums.slice(0,5).map(Number);
  if(![t,o,h,l,c,v].every(Number.isFinite)||l<=0||v<0||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error('Invalid OHLCV candle: '+JSON.stringify(row));
  seen.set(t,{t,o,h,l,c,v});
 } return [...seen.values()].sort((a,b)=>a.t-b.t);
}
export function backtest(bars,{strategy,from,to,cash=100000,quantity=1,slipBps=5,feeBps=10,flatFee=0,budgetSizing=false,windowStart=555,windowEnd=900}){
 if(!Object.hasOwn(presets,strategy)||!bars.length)throw Error('No candles available for this test');
 for(const [v,min,max] of [[cash,1,1e9],[quantity,1,1e6],[slipBps,0,500],[feeBps,0,500],[flatFee,0,1e5]]) if(!Number.isFinite(v)||v<min||v>max)throw Error('Invalid simulation settings');
 if(!Number.isInteger(quantity))throw Error('Quantity must be a whole number');
 const intraday=presets[strategy].interval==='5minute', orb=strategy==='orb'||strategy==='orbVolume', strict=strategy==='orbVolume', trades=[], curve=[], warnings=new Set(); const roi=x=>x*slipBps/10000;
 let p,pending,realized=0,peak=cash,maxDrawdown=0,today='',range=[],used=false,priorHigh=null,sessionHigh=-Infinity,sessionPV=0,sessionVolume=0,prevVwap=null,prevClose=null;
 const exit=(b,raw,reason,at=b.t)=>{const price=raw-roi(raw), size=p.size, gross=(price-p.price)*size, fees=p.fees+flatFee+price*size*feeBps/10000;const net=gross-fees;realized+=net;trades.push({signal:p.signal,entryTime:p.at,exitTime:at,entry:p.price,exit:price,stop:p.stop,target:p.target,quantity:size,reason,gross,fees,net});p=null;};
 const mm=t=>+t.slice(11,13)*60+ +t.slice(14,16);
 for(let i=0;i<bars.length;i++){
  const b=bars[i],stamp=ist(b.t),day=stamp.slice(0,10),min=mm(stamp), n=bars[i+1], nSame=n&&ist(n.t).slice(0,10)===day;
  if(day!==today){priorHigh=Number.isFinite(sessionHigh)?sessionHigh:null;sessionHigh=-Infinity;sessionPV=0;sessionVolume=0;prevVwap=null;prevClose=null;today=day;range=[];used=false;if(intraday)pending=null;}
  let currentVwap=null, crossVwap=false, crossHigh=false;
  if(intraday&&min>=555&&min<900){
   sessionHigh=Math.max(sessionHigh,b.h);
   sessionPV+=b.v*(b.h+b.l+b.c)/3;sessionVolume+=b.v;
   currentVwap=sessionVolume?sessionPV/sessionVolume:null;
   crossVwap=prevVwap!=null&&prevClose<=prevVwap&&currentVwap!=null&&b.c>currentVwap;
   crossHigh=priorHigh!=null&&prevClose!=null&&prevClose<=priorHigh&&b.c>priorHigh;
   prevVwap=currentVwap;prevClose=b.c;
   if(orb&&min<570)range.push(b);
  }
  if(day<from||day>to)continue;
  if(intraday&&(min<windowStart||min>=windowEnd))continue;
  if(pending){const q=pending;pending=null;if(!intraday||(b.t-q.signal===300000&&min<=windowEnd-5)){const price=b.o+roi(b.o),stop=intraday?q.stop:price*.98;const available=cash+realized;const size=budgetSizing?Math.min(1e6,Math.floor((Math.min(cash,available)-flatFee)/(price*(1+feeBps/10000)))):quantity;const fees=flatFee+price*size*feeBps/10000;if(size>=1&&price>stop&&price*size+fees<=available){p={at:b.t,index:i,price,stop,target:intraday?price+(price-stop)*(q.reward??1):price*1.04,fees,signal:q.signal,size};used=true;}}}
  if(p){
   if(b.o<=p.stop)exit(b,b.o,'gap-stop');
   else if(b.o>=p.target)exit(b,p.target,'target',b.t);
   else if(b.l<=p.stop)exit(b,p.stop,b.h>=p.target?'both touched; stop first':'stop',b.t);
   else if(b.h>=p.target)exit(b,p.target,'target',b.t);
   else if(intraday&&min===windowEnd-5)exit(b,b.c,'window close',b.t+300000);
   else if(intraday&&(!nSame||n.t-b.t!==300000)){warnings.add('Missing intraday bars: affected positions flattened at last known close.');exit(b,b.c,'data-gap exit',b.t+300000);}
   else if(!intraday&&i-p.index+1>=10)exit(b,b.c,'time exit');
  }
  if(!p&&n&&ist(n.t).slice(0,10)<=to){
   const prev=bars.slice(Math.max(0,i-20),i);
   if(orb&&nSame&&n.t-b.t===300000&&!used&&min>=570&&min<=windowEnd-10&&range.length===3&&range.every((r,j)=>mm(ist(r.t))===555+j*5)){
    const high=Math.max(...range.map(x=>x.h)),low=Math.min(...range.map(x=>x.l));
    const confirmed=!strict||(currentVwap!=null&&b.c>currentVwap&&b.v>(bars[i-1].v+bars[i-2].v+bars[i-3].v)/3);
    if(b.c>high&&confirmed)pending={signal:b.t,stop:(high+low)/2,reward:strict?2:1};
   } else if(intraday&&!orb&&!used&&nSame&&n.t-b.t===300000&&min<=windowEnd-10&&((strategy==='prevHigh'&&crossHigh)||(strategy==='vwap'&&crossVwap))){
    pending={signal:b.t,stop:Math.min(b.l,b.c*.995)};
   } else if(!intraday&&prev.length===20){
    const sma=a=>a.reduce((s,x)=>s+x.c,0)/20;
    const signal=strategy==='breakout'?b.c>Math.max(...prev.map(x=>x.c)):i>=20&&bars[i-1].c<=sma(prev)&&b.c>sma([...prev.slice(1),b]);
    if(signal)pending={signal:b.t};
   }
  }
  const value=cash+realized+(p?(b.c-p.price)*p.size-p.fees:0);peak=Math.max(peak,value);maxDrawdown=Math.max(maxDrawdown,(peak-value)/peak);curve.push({t:b.t,value});
 }
 if(!curve.length)throw Error('No completed candles in this date range');
 if(p){const b=bars.find(x=>x.t===curve.at(-1).t);exit(b,b.c,'end-of-test mark');curve.at(-1).value=cash+realized;maxDrawdown=Math.max(maxDrawdown,(peak-curve.at(-1).value)/peak);}
 const n=trades.length;
 return {strategy,from,to,settings:{cash,quantity,slipBps,feeBps,flatFee},net:realized,returnPct:100*realized/cash,maxDrawdownPct:100*maxDrawdown,winRate:n?100*trades.filter(t=>t.net>0).length/n:null,trades,curve,warnings:[...warnings],dataHash:createHash('sha256').update(JSON.stringify(bars)).digest('hex')};
}
