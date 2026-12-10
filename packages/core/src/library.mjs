// Published daily-chart strategies with adjustable parameters. Long only, paper only.
import {ist} from './engine.mjs';

const P=(key,label,min,max,value,step=1)=>({key,label,min,max,value,step});

// Indicators return arrays aligned with the input; null until enough history exists.
export function sma(a,n){let sum=0;return a.map((x,i)=>{sum+=x;if(i>=n)sum-=a[i-n];return i>=n-1?sum/n:null;});}
export function ema(a,n){const k=2/(n+1);let e=null;return a.map((x,i)=>{if(i===n-1)e=a.slice(0,n).reduce((s,v)=>s+v,0)/n;else if(i>=n)e+=k*(x-e);return e;});}
export function rsi(a,n){let up=0,down=0;return a.map((x,i)=>{if(!i)return null;const d=x-a[i-1],g=Math.max(d,0),l=Math.max(-d,0);if(i<=n){up+=g/n;down+=l/n;}else{up=(up*(n-1)+g)/n;down=(down*(n-1)+l)/n;}return i<n?null:down?100-100/(1+up/down):100;});}
const highest=(a,i,n)=>i>=n?Math.max(...a.slice(i-n,i)):null;
const lowest=(a,i,n)=>i>=n?Math.min(...a.slice(i-n,i)):null;

// rule: text with {param} slots. signals(bars, params) returns buy(i) and sell(i, barsHeld), both judged on the close of bar i.
export const library=[
 {id:'momentum',name:'Time-series momentum',family:'Trend',evidence:'peer',
  source:{title:'Moskowitz, Ooi & Pedersen, Journal of Financial Economics (2012)',url:'https://w4.stern.nyu.edu/facdir/lpederse/papers/TimeSeriesMomentum.pdf'},
  finding:'The past 12-month return predicted the next returns in all 58 futures contracts studied, over more than 25 years.',
  caveat:'Tested on futures, long and short, with a diversified portfolio. One Indian stock, long only, is a much weaker version. The effect partly reverses after a year.',
  rule:'Every {hold} trading days, own the stock if it is higher than it was {lookback} trading days ago. Otherwise hold cash.',
  params:[P('lookback','Lookback days',20,300,252),P('hold','Review every',5,63,21)],
  signals(b,p){const c=b.map(x=>x.c),up=i=>i>=p.lookback&&c[i]>c[i-p.lookback];return {warmup:p.lookback,buy:i=>up(i),sell:(i,held)=>held%p.hold===0&&!up(i)};}},
 {id:'rsi2',name:'Connors RSI(2) pullback',family:'Mean reversion',evidence:'published',
  source:{title:'StockCharts ChartSchool: RSI(2)',url:'https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/rsi-2'},
  finding:'Larry Connors’ rule for buying short, sharp dips inside a long uptrend. The page gives no performance figures.',
  caveat:'The original uses no stop, so a single loss can be very large. Earnings gaps hurt it.',
  rule:'In an uptrend (above the {trend}-day average), buy when the {period}-day RSI falls to {buy} or lower. Sell on a close above the {exit}-day average.',
  params:[P('period','RSI days',2,14,2),P('buy','Buy below',2,40,5),P('trend','Trend average',20,200,200),P('exit','Exit average',2,20,5)],
  signals(b,p){const c=b.map(x=>x.c),r=rsi(c,p.period),t=sma(c,p.trend),x=sma(c,p.exit);return {warmup:p.trend,buy:i=>t[i]!=null&&r[i]!=null&&c[i]>t[i]&&r[i]<=p.buy,sell:i=>c[i]>x[i]};}},
 {id:'donchian',name:'Donchian channel breakout',family:'Trend',evidence:'mixed',
  source:{title:'Wikipedia: Donchian channel',url:'https://en.wikipedia.org/wiki/Donchian_channel'},
  finding:'The classic breakout behind trend-following. A third-party test cited there found 35% winners, with winners about twice the size of losers.',
  caveat:'The same source says it may lose money after slippage. The shorter exit channel is a common variation, not from that page.',
  rule:'Buy when price closes above the highest high of the last {entry} days. Sell when it closes below the lowest low of the last {exit} days.',
  params:[P('entry','Breakout days',5,100,20),P('exit','Exit days',3,60,10)],
  signals(b,p){const h=b.map(x=>x.h),l=b.map(x=>x.l);return {warmup:Math.max(p.entry,p.exit),buy:i=>i>=p.entry&&b[i].c>highest(h,i,p.entry),sell:i=>i>=p.exit&&b[i].c<lowest(l,i,p.exit)};}},
 {id:'cross',name:'Moving average crossover',family:'Trend',evidence:'published',
  source:{title:'StockCharts ChartSchool: Moving average strategies',url:'https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/moving-average-trading-strategies'},
  finding:'The “golden cross”: a short average rising through a long one marks a new trend.',
  caveat:'Described as a method, without test results. Sideways markets cause repeated false signals.',
  rule:'Buy when the {fast}-day average crosses above the {slow}-day average. Sell when it crosses back below.',
  params:[P('fast','Fast average',3,100,50),P('slow','Slow average',10,200,100)],
  check:p=>p.fast<p.slow?null:'The fast average must be shorter than the slow one.',
  signals(b,p){const c=b.map(x=>x.c),f=sma(c,p.fast),s=sma(c,p.slow);return {warmup:p.slow,buy:i=>i>0&&s[i-1]!=null&&f[i-1]<=s[i-1]&&f[i]>s[i],sell:i=>f[i]<s[i]};}},
 {id:'macd',name:'MACD signal crossover',family:'Momentum',evidence:'published',
  source:{title:'StockCharts ChartSchool: MACD',url:'https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/macd-moving-average-convergence-divergence-oscillator'},
  finding:'Gerald Appel’s indicator from the late 1970s, with the standard 12, 26, 9 settings.',
  caveat:'No test results given. Volatile stretches produce many crossovers.',
  rule:'Buy when the MACD line ({fast} minus {slow}-day) crosses above its {signal}-day signal line. Sell on the reverse cross.',
  params:[P('fast','Fast EMA',3,30,12),P('slow','Slow EMA',10,60,26),P('signal','Signal EMA',3,20,9)],
  check:p=>p.fast<p.slow?null:'The fast EMA must be shorter than the slow one.',
  signals(b,p){const c=b.map(x=>x.c),f=ema(c,p.fast),s=ema(c,p.slow),from=p.slow-1;const line=c.map((_,i)=>i>=from?f[i]-s[i]:null);const sig=[...Array(from).fill(null),...ema(line.slice(from),p.signal)];return {warmup:p.slow+p.signal,buy:i=>i>0&&sig[i-1]!=null&&line[i-1]<=sig[i-1]&&line[i]>sig[i],sell:i=>sig[i]!=null&&line[i]<sig[i]};}},
 {id:'bollinger',name:'Bollinger band bounce',family:'Mean reversion',evidence:'adapted',
  source:{title:'StockCharts ChartSchool: Bollinger Bands',url:'https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-overlays/bollinger-bands'},
  finding:'Standard bands: 20-day average, plus and minus 2 standard deviations.',
  caveat:'The source says touching a band is NOT a signal by itself. This buy and sell rule is this app’s own simple version.',
  rule:'Buy on a close below the lower band ({period}-day average minus {width} deviations). Sell on a close back above the average.',
  params:[P('period','Band days',10,60,20),P('width','Deviations',1,3,2,.1)],
  signals(b,p){const c=b.map(x=>x.c),m=sma(c,p.period),low=m.map((v,i)=>v==null?null:v-p.width*Math.sqrt(c.slice(i-p.period+1,i+1).reduce((s,x)=>s+(x-v)**2,0)/p.period));return {warmup:p.period,buy:i=>low[i]!=null&&c[i]<low[i],sell:i=>c[i]>m[i]};}},
 {id:'nr7',name:'NR7 narrow-range breakout',family:'Breakout',evidence:'published',
  source:{title:'StockCharts ChartSchool: NR7 (after Toby Crabel, 1990)',url:'https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/narrow-range-day-nr7'},
  finding:'A very quiet day often comes before a bigger move. Crabel took profits quickly.',
  caveat:'No test results given, and the page warns the chance of a false break is above average.',
  rule:'After the narrowest day of the last {days}, buy if the next day closes above that day’s high. Sell after {hold} more days.',
  params:[P('days','Narrowest of',4,20,7),P('hold','Hold days',1,15,1)],
  signals(b,p){const range=b.map(x=>x.h-x.l);return {warmup:p.days+1,buy:i=>i>=p.days&&range[i-1]<=Math.min(...range.slice(i-p.days,i))&&b[i].c>b[i-1].h,sell:(i,held)=>held>=p.hold};}}
];
export const catalog=()=>library.map(({signals,check,...s})=>s);

export function settings(strategy,input={}){
 return Object.fromEntries(strategy.params.map(p=>{const v=Number(input[p.key]??p.value);const n=Number.isFinite(v)?Math.min(p.max,Math.max(p.min,v)):p.value;return [p.key,p.step===1?Math.round(n):n];}));
}

// An overnight fall near a clean ratio is treated as a split or bonus issue: earlier prices are scaled to match.
export function adjustSplits(bars){
 const out=bars.map(b=>({...b})),splits=[];
 for(let i=1;i<out.length;i++){
  const move=bars[i].c/bars[i-1].c;if(move>.65)continue;
  const ratio=[1/2,1/3,1/4,1/5,1/10].find(r=>Math.abs(move/r-1)<.12);if(!ratio)continue;
  for(let j=0;j<i;j++){const b=out[j];b.o*=ratio;b.h*=ratio;b.l*=ratio;b.c*=ratio;b.v/=ratio;}
  splits.push({date:ist(bars[i].t).slice(0,10),parts:Math.round(1/ratio)});
 }
 return {bars:out,splits};
}

// Signal on a close, fill at the next bar's open. Cost per side (fees plus slippage): 0.15% delivery, 0.05% intraday.
// Intraday: no buy fills from 14:45, and anything held is sold on the last candle before 15:15.
export function run(bars,id,{params,capital=100000,stopPct=0,targetPct=0,from='0000-00-00',intraday=false,cost=intraday?.0005:.0015}={}){
 const strategy=typeof id==='object'?id:library.find(s=>s.id===id);if(!strategy)throw Error('Unknown strategy.');
 const p=settings(strategy,params),problem=strategy.check?.(p);if(problem)throw Error(problem);
 const s=strategy.signals(bars,p),date=b=>ist(b.t).slice(0,10);
 const minute=t=>Math.floor((t+19800000)%86400000/60000);
 // stamp is what tables show; at is what the chart plots (IST written as UTC).
 const stamp=b=>intraday?ist(b.t).replace('T',' '):date(b),at=b=>intraday?(b.t+19800000)/1000:date(b);
 const start=bars.findIndex((b,i)=>i>=s.warmup&&date(b)>=from);
 if(start<0||bars.length-start<20)throw Error('Not enough price history for these settings. Shorten the lookback or the test period.');
 let cash=capital,pos=null,order=null,peak=capital,drawdown=0,held=0;const trades=[],curve=[];
 // Length of one candle, taken from the closest pair.
 const size=intraday?Math.min(...bars.slice(1,200).map((b,i)=>b.t-bars[i].t).filter(d=>d>0)):0;
 const close=(price,b,reason)=>{const value=pos.qty*price*(1-cost);cash+=value;trades.push({in:pos.date,inAt:pos.at,out:stamp(b),outAt:at(b),entry:pos.price,exit:price,qty:pos.qty,net:value-pos.paid,pct:100*(value/pos.paid-1),reason});pos=null;};
 const base=bars[start].c;
 for(let i=start;i<bars.length;i++){
  const b=bars[i];
  const lastOfDay=intraday&&(!bars[i+1]||date(bars[i+1])!==date(b)&&minute(b.t+size)>=915||minute(b.t+size)>=915);
  if(order==='buy'&&!pos&&!(intraday&&minute(b.t)>=885)){const qty=Math.floor(cash/(b.o*(1+cost)));if(qty>0){const paid=qty*b.o*(1+cost);cash-=paid;pos={qty,price:b.o,paid,date:stamp(b),at:at(b),day:date(b)};held=0;}}
  else if(order==='sell'&&pos)close(b.o,b,'rule');
  order=null;
  // A day with missing candles at the end still cannot carry a position overnight.
  if(intraday&&pos&&pos.day!==date(b))close(bars[i-1].c,bars[i-1],'day end');
  if(pos&&stopPct>0){const stop=pos.price*(1-stopPct/100);if(b.l<=stop)close(Math.min(b.o,stop),b,'stop');}
  if(pos&&targetPct>0){const target=pos.price*(1+targetPct/100);if(b.h>=target)close(Math.max(b.o,target),b,'target');}
  if(pos&&lastOfDay)close(b.c,b,'day end');
  else if(pos){held++;if(s.sell(i,held))order='sell';}else if(s.buy(i)&&!lastOfDay)order='buy';
  const value=cash+(pos?pos.qty*b.c:0);peak=Math.max(peak,value);drawdown=Math.max(drawdown,(peak-value)/peak);
  // One equity point per day keeps the curve readable.
  if(curve.at(-1)?.date===date(b))curve.pop();
  curve.push({date:date(b),value,hold:capital*b.c/base});
 }
 const final=curve.at(-1).value,wins=trades.filter(t=>t.net>0).length;
 // A one-day move this large is usually an unadjusted split or bonus issue.
 const jump=bars.slice(start).find((b,i)=>Math.abs(b.c/bars[start+i-1]?.c-1)>.35);
 const shown=bars.slice(start);
 const candles=shown.map(b=>({time:at(b),open:b.o,high:b.h,low:b.l,close:b.c}));
 const markers=[...trades.flatMap(t=>[{time:t.inAt,side:'buy'},{time:t.outAt,side:'sell'}]),...(pos?[{time:pos.at,side:'buy'}]:[])].sort((a,b)=>a.time<b.time?-1:a.time>b.time?1:0);
 const lines=(strategy.overlays?.(bars)??[]).map(l=>({name:l.name,data:shown.flatMap((b,i)=>l.values[start+i]==null?[]:[{time:at(b),value:l.values[start+i]}])}));
 return {candles,markers,lines,ledger:trades.slice(-100).reverse(),id:strategy.id,params:p,intraday,from:curve[0].date,to:curve.at(-1).date,final,returnPct:100*(final/capital-1),holdPct:100*(curve.at(-1).hold/capital-1),maxDrawdownPct:100*drawdown,trades:trades.length,winRate:trades.length?100*wins/trades.length:null,recent:trades.slice(-5).reverse(),open:pos?{in:pos.date,entry:pos.price,qty:pos.qty}:null,signalToday:order,curve,splitWarning:jump?date(jump):null};
}
