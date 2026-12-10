// Builder coach: explains what each rule does and searches for better settings without fooling you.
import {cleanSpec,say,operators} from './pine.mjs';
import {customStrategy} from './custom.mjs';
import {run} from './library.mjs';
import {ist} from './engine.mjs';

const date=b=>ist(b.t).slice(0,10);
// How often each buy rule is true on its own, and all of them together.
export function ruleStats(bars,raw,from){
 const spec=cleanSpec(raw),signals=customStrategy(spec).signals(bars);
 const days=bars.map((b,i)=>i).filter(i=>i>=signals.warmup&&date(bars[i])>=from);
 const count=buy=>days.filter(buy).length;
 return {days:days.length,together:count(signals.buy),rules:spec.entry.map(r=>({text:`${say(r.left)} ${operators[r.op]} ${say(r.right)}`,days:count(customStrategy({...spec,entry:[r]}).signals(bars).buy)}))};
}

// One change at a time, so every suggestion is easy to understand.
export function variations(raw){
 const spec=cleanSpec(raw),out=[];
 const add=(label,change)=>{const next=structuredClone(spec);change(next);out.push({label,spec:next});};
 for(const side of ['entry','exit'])spec[side].forEach((r,i)=>{
  for(const end of ['left','right']){
   const o=r[end];if(o.n===undefined)continue;
   const values=o.type==='number'?[o.n-10,o.n-5,o.n+5,o.n+10]:[.5,.75,1.5,2].map(f=>Math.round(o.n*f));
   for(const n of new Set(values))if(n!==o.n&&n>=2&&n<=300)add(`${side==='entry'?'Buy':'Sell'} rule: change ${say(o)} to ${say({...o,n})}`,s=>{s[side][i][end].n=n;});
  }
 });
 for(const v of [0,3,5,8,12])if(v!==spec.stopPct)add(v?`Use a ${v}% stop loss`:'Remove the stop loss',s=>{s.stopPct=v;});
 for(const v of [0,8,15,25])if(v!==spec.targetPct)add(v?`Take profit at ${v}%`:'Remove the profit target',s=>{s.targetPct=v;});
 if(spec.entry.length>1)spec.entry.forEach((r,i)=>add(`Drop the buy rule “${say(r.left)} ${operators[r.op]} ${say(r.right)}”`,s=>{s.entry.splice(i,1);}));
 return out;
}

// Choose on the first 70% of the period, then report how each choice did on the 30% it never saw.
export function optimize(bars,raw,{from,capital,intraday=false}){
 const spec=cleanSpec(raw),period=bars.filter(b=>date(b)>=from);
 if(period.length<150)throw Error('Pick a longer period to search for better settings.');
 const split=date(period[Math.floor(period.length*.7)]);
 const past=bars.filter(b=>date(b)<split);
 const test=(data,s,start)=>{const r=run(data,customStrategy(s),{capital,stopPct:s.stopPct,targetPct:s.targetPct,from:start,intraday});return {returnPct:r.returnPct,drawdown:r.maxDrawdownPct,trades:r.trades};};
 // Reward return, penalise deep falls.
 const score=r=>r.returnPct-.5*r.drawdown;
 const base={past:test(past,spec,from),unseen:test(bars,spec,split)};
 const all=variations(spec);
 const ideas=all.flatMap(v=>{try{const r=test(past,v.spec,from);return r.trades>=3&&score(r)>score(base.past)+1?[{...v,past:r}]:[];}catch{return [];}})
  .sort((a,b)=>score(b.past)-score(a.past))
  // Changes that trade identically are the same idea.
  .filter((v,i,list)=>list.findIndex(o=>o.past.returnPct===v.past.returnPct&&o.past.trades===v.past.trades)===i).slice(0,4)
  .map(v=>{const unseen=test(bars,v.spec,split);return {...v,unseen,holds:unseen.trades>0&&score(unseen)>score(base.unseen)};});
 return {split,tried:all.length,base,ideas};
}
