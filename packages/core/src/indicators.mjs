// Chart maths. Bars are {time (seconds, IST written as UTC), open, high, low, close, volume}.
// Every function returns one value per bar, null until there is enough history.
export function sma(v,n){
 let sum=0,count=0;
 return v.map((x,i)=>{if(x!=null){sum+=x;count++;}if(i>=n&&v[i-n]!=null){sum-=v[i-n];count--;}return count===n?sum/n:null;});
}
export function ema(v,n){
 const k=2/(n+1);let last=null,seed=[];
 return v.map(x=>{
  if(x==null)return null;
  if(last==null){seed.push(x);if(seed.length<n)return null;return last=seed.reduce((a,b)=>a+b,0)/n;}
  return last=x*k+last*(1-k);
 });
}
export function rsi(v,n=14){
 let up=0,down=0;
 return v.map((x,i)=>{
  if(!i)return null;
  const d=x-v[i-1],g=Math.max(d,0),l=Math.max(-d,0);
  if(i<=n){up+=g/n;down+=l/n;if(i<n)return null;}else{up=(up*(n-1)+g)/n;down=(down*(n-1)+l)/n;}
  return down===0?(up===0?50:100):100-100/(1+up/down);
 });
}
export function macd(v){
 const fast=ema(v,12),slow=ema(v,26),line=v.map((_,i)=>slow[i]==null?null:fast[i]-slow[i]),signal=ema(line,9);
 return {line,signal,histogram:line.map((x,i)=>signal[i]==null?null:x-signal[i])};
}
export function bollinger(v,n=20,k=2){
 const mid=sma(v,n);
 const dev=mid.map((m,i)=>m==null?null:Math.sqrt(v.slice(i-n+1,i+1).reduce((s,x)=>s+(x-m)**2,0)/n));
 return {mid,upper:mid.map((m,i)=>m==null?null:m+k*dev[i]),lower:mid.map((m,i)=>m==null?null:m-k*dev[i])};
}
// Resets each day.
export function vwap(bars){
 let day=null,pv=0,vol=0;
 return bars.map(b=>{
  const d=Math.floor(b.time/86400);if(d!==day){day=d;pv=0;vol=0;}
  pv+=(b.high+b.low+b.close)/3*b.volume;vol+=b.volume;
  return vol?pv/vol:null;
 });
}
export function heikinAshi(bars){
 let open=null,close=null;
 return bars.map(b=>{
  const c=(b.open+b.high+b.low+b.close)/4;
  open=open==null?(b.open+b.close)/2:(open+close)/2;close=c;
  return {...b,open,close:c,high:Math.max(b.high,open,c),low:Math.min(b.low,open,c)};
 });
}
// Joins smaller bars into bigger ones. keyOf says which bigger bar a time belongs to.
export function group(bars,keyOf){
 const out=[];let key=null;
 for(const b of bars){
  const k=keyOf(b.time),last=out.at(-1);
  if(k!==key){key=k;out.push({...b});}
  else{last.high=Math.max(last.high,b.high);last.low=Math.min(last.low,b.low);last.close=b.close;last.volume+=b.volume;}
 }
 return out;
}
// Intraday buckets start at the 09:15 open; weeks start on Monday.
export const minutes=n=>t=>Math.floor(t/86400)+':'+Math.floor((t%86400-33300)/(n*60));
export const weeks=t=>Math.floor((Math.floor(t/86400)+3)/7);

// The latest bar read as positive, neutral or negative facts.
export function technicals(bars){
 const c=bars.map(b=>b.close),last=c.at(-1),out=[];
 const add=(sentiment,title,why)=>out.push({sentiment,title,why});
 for(const n of [20,50,200]){
  const a=sma(c,n).at(-1);if(a==null)continue;
  add(last>a?'positive':'negative',`${last>a?'Above':'Below'} ${n}-bar average`,`${Math.abs((last/a-1)*100).toFixed(1)}% ${last>a?'above':'below'} ${a.toFixed(2)}.`);
 }
 const r=rsi(c).at(-1);
 if(r!=null)add(r>70||r<30?'negative':r>=50?'positive':'neutral',`RSI ${r.toFixed(0)}`,r>70?'Overbought. The rise may be stretched.':r<30?'Oversold. Falling fast.':r>=50?'Buyers have the edge.':'Slightly weak.');
 const m=macd(c).histogram.at(-1);
 if(m!=null)add(m>0?'positive':'negative',m>0?'MACD rising':'MACD falling',m>0?'Momentum is above its signal line.':'Momentum is below its signal line.');
 return out;
}
