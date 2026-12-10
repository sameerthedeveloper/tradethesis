// Turns a builder spec into a strategy the library backtester can run.
import {cleanSpec} from './pine.mjs';
import {sma,ema,rsi} from './library.mjs';

export function customStrategy(raw){
 const spec=cleanSpec(raw);
 const labels={sma:'SMA',ema:'EMA',highest:'High',lowest:'Low'};
 // Indicators measured in rupees can be drawn on the price chart.
 const overlays=bars=>{
  const wanted=new Map([...spec.entry,...spec.exit].flatMap(r=>[r.left,r.right]).filter(o=>labels[o.type]).map(o=>[labels[o.type]+' '+o.n,o]));
  const c=bars.map(b=>b.c);
  return [...wanted].map(([name,o])=>({name,values:o.type==='sma'?sma(c,o.n):o.type==='ema'?ema(c,o.n):bars.map((_,i)=>i>=o.n?Math[o.type==='highest'?'max':'min'](...bars.slice(i-o.n,i).map(b=>o.type==='highest'?b.h:b.l)):null)}));
 };
 return {id:'custom',params:[],spec,overlays,signals(bars){
  const c=bars.map(b=>b.c),v=bars.map(b=>b.v),cache=new Map();
  const past=(key,n,pick)=>bars.map((_,i)=>i>=n?pick(...bars.slice(i-n,i).map(b=>b[key])):null);
  const series=o=>{const k=o.type+':'+o.n;if(!cache.has(k))cache.set(k,o.type==='close'?c:o.type==='volume'?v:o.type==='number'?c.map(()=>o.n):o.type==='sma'?sma(c,o.n):o.type==='ema'?ema(c,o.n):o.type==='rsi'?rsi(c,o.n):o.type==='volsma'?sma(v,o.n):o.type==='highest'?past('h',o.n,Math.max):past('l',o.n,Math.min));return cache.get(k);};
  const test=r=>{const a=series(r.left),b=series(r.right);return i=>{
   if(a[i]==null||b[i]==null)return false;
   if(r.op==='above')return a[i]>b[i];
   if(r.op==='below')return a[i]<b[i];
   if(!i||a[i-1]==null||b[i-1]==null)return false;
   return r.op==='crossUp'?a[i-1]<=b[i-1]&&a[i]>b[i]:a[i-1]>=b[i-1]&&a[i]<b[i];
  };};
  const buys=spec.entry.map(test),sells=spec.exit.map(test);
  const warmup=Math.max(1,...[...spec.entry,...spec.exit].flatMap(r=>[r.left,r.right]).map(o=>o.type==='number'?0:o.n??0));
  return {warmup,buy:i=>buys.every(f=>f(i)),sell:i=>sells.some(f=>f(i))};
 }};
}
