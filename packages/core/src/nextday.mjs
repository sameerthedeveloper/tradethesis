// After the close: where tomorrow may turn, and what a long trade would need. Worked out from candles only.
// Bars are {t,o,h,l,c,v}, daily, oldest first, the last one being the session just finished.
import {technicals} from './indicators.mjs';
import {positionSize} from './sizing.mjs';
import {overall} from './signals.mjs';

const tickSize=p=>p<250?.01:p<1000?.05:p<5000?.1:p<10000?.5:p<20000?1:5;
const toTick=(p,round=Math.round)=>{const t=tickSize(p);return Math.round(round(p/t+(round===Math.ceil?-1e-7:1e-7))*t*100)/100;};
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});

// Average true range: how far the stock usually travels in a day.
export function atr(bars,n=14){
 const ranges=bars.slice(1).map((b,i)=>Math.max(b.h-b.l,Math.abs(b.h-bars[i].c),Math.abs(b.l-bars[i].c)));
 const used=ranges.slice(-n);
 return used.reduce((s,x)=>s+x,0)/used.length;
}
// Classic floor-trader pivots from the last session.
export function pivots({h,l,c}){
 const p=(h+l+c)/3;
 return {p,r1:2*p-l,r2:p+h-l,r3:h+2*(p-l),s1:2*p-h,s2:p-(h-l),s3:l-2*(h-p)};
}
// A turn that stood out for three days on each side.
function swings(bars){
 const out=[];
 for(let i=3;i<bars.length-3;i++){
  const near=bars.slice(i-3,i+4);
  if(bars[i].h===Math.max(...near.map(b=>b.h)))out.push([bars[i].h,'turned down here',2]);
  if(bars[i].l===Math.min(...near.map(b=>b.l)))out.push([bars[i].l,'turned up here',2]);
 }
 return out;
}
// Prices within a third of a day's range of each other are one level; the more reasons, the stronger.
export function levels(bars){
 const day=bars.at(-1),range=atr(bars),close=day.c,month=bars.slice(-20),p=pivots(day);
 const found=[...swings(bars.slice(-120)),
  [day.h,'today’s high',2],[day.l,'today’s low',2],
  [Math.max(...month.map(b=>b.h)),'20-day high',2],[Math.min(...month.map(b=>b.l)),'20-day low',2],
  ...['r1','r2','r3','s1','s2','s3'].map(k=>[p[k],'pivot '+k.toUpperCase(),1])
 ].filter(([price])=>price>0).sort((a,b)=>a[0]-b[0]);
 const groups=[];
 for(const f of found){
  const g=groups.at(-1);
  if(g&&f[0]-g[0][0]<=range*.35)g.push(f);else groups.push([f]);
 }
 const merged=groups.map(g=>{
  const weight=g.reduce((s,f)=>s+f[2],0);
  return {price:toTick(g.reduce((s,f)=>s+f[0]*f[2],0)/weight),why:[...new Set(g.map(f=>f[1]))].slice(0,3),strength:weight>=6?3:weight>=3?2:1};
 });
 const side=(sign)=>{
  const list=merged.filter(x=>sign*(x.price-close)>range*.1).sort((a,b)=>sign*(a.price-b.price)).slice(0,3);
  // At a fresh high or low there is no history to lean on, so typical day ranges stand in.
  for(let n=1;list.length<3;n++){
   const price=toTick((list.at(-1)?.price??close)+sign*range);
   if(price<=0)break;
   list.push({price,why:['one usual day’s range further'],strength:1});
  }
  return list;
 };
 return {resistances:side(1),supports:side(-1),pivot:toTick(p.p),atr:range};
}

// Entry at `level`, stop beyond it, target at the first real resistance that pays at least 1.5 times the risk.
function plan(kind,level,range,resistances,capital){
 const entry=toTick(level+range*.1,Math.ceil),stop=toTick(level-range*(kind==='breakout'?.6:.5),Math.floor),risk=entry-stop;
 if(!(stop>0&&risk>0))return null;
 const target=resistances.find(r=>r.price-entry>=risk*1.5)?.price??toTick(entry+risk*2);
 const p={kind,level,entry,stop,target,risk,reward:(target-entry)/risk};
 return {...p,size:positionSize(p,capital)};
}

function mood(bars){
 const day=bars.at(-1),before=bars.at(-2),change=(day.c/before.c-1)*100;
 const out=technicals(bars.map(b=>({close:b.c})));
 const where=day.h>day.l?(day.c-day.l)/(day.h-day.l):.5;
 out.unshift(where>=.7?{sentiment:'positive',title:'Closed near the high',why:'Buyers were still in charge at the bell.'}
  :where<=.3?{sentiment:'negative',title:'Closed near the low',why:'Sellers were still in charge at the bell.'}
  :{sentiment:'neutral',title:'Closed mid-range',why:'Neither side finished ahead.'});
 const usual=bars.slice(-21,-1).reduce((s,b)=>s+b.v,0)/Math.min(20,bars.length-1);
 if(usual>0&&day.v>0){
  const times=day.v/usual;
  out.push(times>=1.3?{sentiment:change>=0?'positive':'negative',title:'Heavy volume',why:`${times.toFixed(1)}× the 20-day average, on ${change>=0?'an up':'a down'} day.`}
   :{sentiment:'neutral',title:times<.7?'Thin volume':'Normal volume',why:`${times.toFixed(1)}× the 20-day average.`});
 }
 return out;
}

export function nextDay(bars,capital){
 if(bars.length<30)throw Error('Needs at least 30 daily candles; found '+bars.length+'.');
 const day=bars.at(-1),before=bars.at(-2),l=levels(bars);
 const breakout=plan('breakout',l.resistances[0].price,l.atr,l.resistances.slice(1),capital);
 const dip=plan('dip',l.supports[0].price,l.atr,l.resistances,capital);
 const gap=toTick(breakout.entry+l.atr*.5);
 return {
  day:{open:day.o,high:day.h,low:day.l,close:day.c,change:(day.c/before.c-1)*100},
  ...l,
  plans:[
   breakout&&{...breakout,when:`Only if price closes a 5-minute candle above ${money(breakout.level)}.`,skip:`Skip if it opens above ${money(gap)}. Too far to chase.`},
   dip&&{...dip,when:`Only if price falls to about ${money(dip.level)} and then turns up.`,skip:`Skip if it opens below ${money(dip.stop)}. The support has already failed.`}
  ].filter(Boolean),
  signals:mood(bars)
 };
}

// The next day the exchange is normally open. Exchange holidays are not known here.
export function nextWorkingDay(date){
 const d=new Date(date+'T00:00:00Z');
 do d.setUTCDate(d.getUTCDate()+1);while(d.getUTCDay()%6===0);
 return d.toISOString().slice(0,10);
}
const lean=m=>m.up>m.down?1:m.down>m.up?-1:0;
// Chart and headlines each get one vote. Two agreeing votes make a plan worth having; two against say stand aside.
export function decide(result,news){
 const chart=overall(result.signals),stories=news?.items?.length?overall(news.items):null;
 const total=lean(chart)+(stories?lean(stories):0);
 const label=total>=1?'Worth planning':total===0?'Wait for the open':'Stand aside';
 const why=[`The close reads ${chart.label.toLowerCase()}.`,stories?`Headlines read ${stories.label.toLowerCase()}.`:news?.error??'No headlines found, so only the chart counts.'];
 if(total===0&&stories&&lean(chart)!==lean(stories))why.push('Chart and news disagree. Let the first candles show who is right.');
 if(total<0)why.push('Long plans below are for reference only. Nothing here says to buy.');
 const gaps=news?.items?.filter(n=>n.risk).length??0,[breakout,dip]=[result.plans.find(p=>p.kind==='breakout'),result.plans.find(p=>p.kind==='dip')];
 const before=[
  breakout&&dip?`At 09:08 check the opening price. Above ${money(toTick(breakout.entry+result.atr*.5))} skip the breakout. Below ${money(dip.stop)} skip the dip.`:null,
  gaps?`${gaps} headline${gaps>1?'s':''} could move the price at the open. Let the first 5-minute candle finish before acting.`:'Let the first 5-minute candle finish before acting.',
  'Enter only at a trigger above. Place the stop the moment you are in, and never move it lower.',
  'Square off by 15:00 if neither stop nor target was hit.'
 ].filter(Boolean);
 return {stance:{label,tone:total>=1?'good':total<0?'bad':'plain',why},before,newsMood:stories&&{label:stories.label,tone:stories.tone},chartMood:{label:chart.label,tone:chart.tone}};
}
