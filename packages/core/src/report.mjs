// The combo report: backtests, price analysis, company fundamentals and news for one stock.
import {library,run,adjustSplits} from './library.mjs';
import {technicals,sma} from './indicators.mjs';
import {overall} from './signals.mjs';
import {ist} from './engine.mjs';
const dms=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
// Keeps charts light enough to store with the chat.
const thin=(list,max)=>list.filter((_,i)=>i%Math.ceil(list.length/max)===0||i===list.length-1);
const round=n=>Math.round(n*100)/100;

// bars: daily {t,o,h,l,c,v}. Every library strategy is run over 3 years and again over the last year alone.
export function backtests(bars,capital){
 const today=bars.at(-1).t,from=years=>iso(today-years*365*dms);
 const rows=library.flatMap(s=>{
  try{
   const long=run(bars,s.id,{capital,from:from(3)});
   let recent=null;try{recent=run(bars,s.id,{capital,from:from(1)});}catch{}
   return [{id:s.id,name:s.name,returnPct:long.returnPct,holdPct:long.holdPct,drawdown:long.maxDrawdownPct,trades:long.trades,winRate:long.winRate,final:long.final,lastYear:recent?.returnPct??null,lastYearHold:recent?.holdPct??null,from:long.from,to:long.to,long}];
  }catch{return [];}
 }).sort((a,b)=>b.returnPct-a.returnPct);
 if(!rows.length)throw Error('Not enough price history to backtest this stock.');
 const best=rows[0].long;
 return {rows:rows.map(({long,...r})=>r),best:{name:rows[0].name,curve:thin(best.curve,160).map(p=>({date:p.date,value:round(p.value),hold:round(p.hold)})),trades:best.ledger.slice(0,10).map(t=>({in:t.in,out:t.out,entry:round(t.entry),exit:round(t.exit),pct:round(t.pct)}))}};
}

export function priceAnalysis(bars){
 const c=bars.map(b=>b.c),last=c.at(-1),year=bars.slice(-250);
 const change=n=>c.length>n?(last/c.at(-1-n)-1)*100:null;
 const moves=c.slice(-250).map((x,i,a)=>i?Math.log(x/a[i-1]):0).slice(1);
 const mean=moves.reduce((a,b)=>a+b,0)/moves.length;
 const volatility=Math.sqrt(moves.reduce((a,b)=>a+(b-mean)**2,0)/moves.length*250)*100;
 const s50=sma(c,50),s200=sma(c,200),start=Math.max(0,bars.length-250);
 const series=thin(bars.slice(start).map((b,i)=>({date:ist(b.t).slice(0,10),close:round(b.c),sma50:s50[start+i]==null?null:round(s50[start+i]),sma200:s200[start+i]==null?null:round(s200[start+i])})),130);
 return {last:round(last),asOf:ist(bars.at(-1).t).slice(0,10),high:round(Math.max(...year.map(b=>b.h))),low:round(Math.min(...year.map(b=>b.l))),
  returns:[['1 month',change(21)],['3 months',change(63)],['6 months',change(125)],['1 year',change(250)]],volatility,series,
  reading:technicals(bars.map(b=>({close:b.c})))};
}

// One line per area, so the first page answers the question.
export function summarise({tests,price,fundamentals,news}){
 const out=[],top=tests.rows[0],beat=tests.rows.filter(r=>r.returnPct>r.holdPct).length;
 const add=(area,sentiment,text)=>out.push({area,sentiment,text});
 add('Backtest',beat===0?'negative':beat>tests.rows.length/2?'positive':'neutral',`${beat} of ${tests.rows.length} strategies beat simply holding over 3 years. Best: ${top.name}, ${top.returnPct>=0?'+':''}${top.returnPct.toFixed(1)}% against ${top.holdPct>=0?'+':''}${top.holdPct.toFixed(1)}%.`);
 const trend=overall(price.reading);
 add('Price',trend.tone==='good'?'positive':trend.tone==='bad'?'negative':'neutral',`Technicals are ${trend.label.toLowerCase()}. ${(100*(1-price.last/price.high)).toFixed(1)}% below the 52-week high.`);
 for(const [area,part,noun] of [['Fundamentals',fundamentals,'findings'],['News',news,'headlines']]){
  if(!part?.items?.length){add(area,'neutral',part?.error??'Nothing found.');continue;}
  const m=overall(part.items);
  add(area,m.tone==='good'?'positive':m.tone==='bad'?'negative':'neutral',`${m.up} positive, ${m.flat} neutral, ${m.down} negative ${noun}.`);
 }
 return out;
}

export {adjustSplits};
