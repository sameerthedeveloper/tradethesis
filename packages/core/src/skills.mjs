// Chat skills: a JavaScript port of rules from niftytrader36/india-day-trader-skill (MIT, see README).
// Long only, paper only. Nothing here can place an order.
import {normalize,ist} from './engine.mjs';
import {charges,positionSize,riskCheck} from './sizing.mjs';
export {charges,positionSize,riskCheck};
import {readWhen,stripWritten} from './when.mjs';
import {nextDay} from './nextday.mjs';

export const commands={
 plan:'Plan the next working day: levels, entries, stops and the news',
 nextday:'After the close: tomorrow’s supports, resistances, entries and stop losses',
 trade:'Full ticket: entry, stop, target, size, risk check and odds',
 scan:'Daily chart rules for up to 8 stocks',
 entry:'Did the opening-range breakout trigger?',
 exit:'Stop and target for that entry',
 size:'How many shares your capital allows',
 risk:'Pass or block against safety limits',
 odds:'10,000 replays: target first or stop first?',
 news:'Headlines from the last 7 days',
 analyst:'Latest quarterly results, with sources',
 insiders:'Promoter trades, bulk and block deals',
 alerts:'Price alerts: /alerts SPAL above 250',
 broker:'Paper orders: ticket, approve, flatten',
 report:'PDF report: backtests, price analysis, fundamentals and news'
};
const aliases={tomorrow:'nextday',eod:'nextday',aftermarket:'nextday',scanner:'scan',budget:'size',timemachine:'odds',help:'help'};
const dms=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
const minuteOf=t=>{const s=ist(t);return +s.slice(11,13)*60+ +s.slice(14,16);};
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

export function parseCommand(text,today){
 const m=text.trim().match(/^\/(?:india-)?([a-z]+)\b\s*(.*)$/is);
 if(!m)return null;
 const name=aliases[m[1].toLowerCase()]??m[1].toLowerCase();
 if(!Object.hasOwn(commands,name))return {name:'help'};
 let rest=m[2],date=null;
 // "yesterday" or "10 Dec" become a plain date before the other words are read.
 const when=readWhen(rest,today);
 if(when.from&&(when.phrase||!/\d{4}/.test(rest))){date=when.from;rest=when.phrase?rest.replace(when.phrase,' '):stripWritten(rest);}
 rest=rest.replace(/\b(?:(\d{4}-\d{2}-\d{2})|(\d{1,2})[\/-](\d{1,2})[\/-](\d{4}))\b/,(_,a,d,mo,y)=>{date=a??y+'-'+mo.padStart(2,'0')+'-'+d.padStart(2,'0');return ' ';});
 let capital=null;
 rest=rest.replace(/(?:₹|\bRs\.?\s*|\bINR\s*)?\b(\d[\d,]*(?:\.\d+)?)(k)?\s*(?:Rs\b|INR\b|rupees\b|₹)?(?![\w&-])/i,(_,n,k)=>{capital=Number(n.replaceAll(',',''))*(k?1000:1);return ' ';});
 const filler=new Set(['ON','WITH','CAPITAL','BUDGET','FOR','AND','TODAY','TOMORROW','RS','INR','NSE']);
 const symbols=[...new Set(rest.toUpperCase().split(/[\s,]+/).filter(s=>/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(s)&&!filler.has(s)))].slice(0,8);
 if(date&&(!Number.isFinite(Date.parse(date))||iso(Date.parse(date))!==date||date>today))return {name,symbols,capital,date,error:'Use a real date that is today or earlier.'};
 return {name,symbols,capital:capital??10000,date};
}

export const tickSize=p=>p<250?.01:p<1000?.05:p<5000?.1:p<10000?.5:p<20000?1:5;
const floorTick=p=>{const t=tickSize(p);return Math.round(Math.floor(p/t+1e-7)*t*100)/100;};

// First completed 5-minute close above the 09:15–09:30 high, no later than 14:45.
export function findEntry(bars,live=false){
 const range=bars.filter(b=>minuteOf(b.t)<570);
 if(range.length<3)return {status:'nodata'};
 const high=Math.max(...range.map(b=>b.h)),low=Math.min(...range.map(b=>b.l));
 const hit=bars.find(b=>{const m=minuteOf(b.t);return m>=570&&m+5<=885&&b.c>high;});
 const last=bars.at(-1);
 if(hit)return {status:'triggered',high,low,time:clock(minuteOf(hit.t)+5),minute:minuteOf(hit.t)+5,price:hit.c,last:last.c};
 return {status:live&&minuteOf(last.t)+5<885?'waiting':'none',high,low,last:last.c};
}

export function exitPlan(entry){
 const price=entry.price,stop=floorTick((entry.high+entry.low)/2),risk=price-stop;
 if(risk<Math.max(tickSize(price),price*.0005))return {refused:'Stop is too close to the entry to be meaningful.'};
 return {entry:price,stop,target:floorTick(price+2*risk),risk,reward:2,flatBy:'15:00'};
}

function random(seed){return()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
// Replays the rest of the day by drawing past 5-minute moves from the same time of day.
export function odds(history,entry,plan,qty,{replays=10000,seed=19}={}){
 const sessions=new Map();
 for(const b of history){const d=ist(b.t).slice(0,10);if(!sessions.has(d))sessions.set(d,[]);sessions.get(d).push(b);}
 const full=[...sessions.values()].filter(s=>s.length>=50);
 if(full.length<20)return {refused:'Needs 20 past sessions with enough candles; found '+full.length+'.'};
 const slots=new Map();
 for(const s of full)for(let i=1;i<s.length;i++){
  if(s[i].t-s[i-1].t!==300000)continue;
  const p=s[i-1].c,m=minuteOf(s[i].t);if(!slots.has(m))slots.set(m,[]);
  slots.get(m).push([s[i].o/p,s[i].h/p,s[i].l/p,s[i].c/p]);
 }
 const pools=[];
 for(let m=entry.minute;m<900;m+=5){const pool=[-10,-5,0,5,10].flatMap(k=>slots.get(m+k)??[]);if(pool.length)pools.push(pool);}
 if(!pools.length)return {refused:'No time left before the 15:00 exit.'};
 const rand=random(seed),n=Math.max(1,qty);let target=0,stop=0,gross=0,net=0;
 for(let k=0;k<replays;k++){
  let price=plan.entry,exit=null;
  for(const pool of pools){
   const [o,h,l,c]=pool[Math.floor(rand()*pool.length)];
   if(price*o<=plan.stop||price*l<=plan.stop){exit=plan.stop;stop++;break;}
   if(price*h>=plan.target){exit=plan.target;target++;break;}
   price*=c;
  }
  exit??=price;
  const r=(exit-plan.entry)/plan.risk;gross+=r;net+=r-charges(n,plan.entry,exit)/(n*plan.risk);
 }
 const pct=x=>100*x/replays,decided=target+stop,share=decided?100*target/decided:0,even=100/(1+plan.reward),gap=share-even;
 const verdict=Math.abs(gap)<=5?'Close to break-even':(Math.abs(gap)<15?'Leans ':'Strongly ')+'toward the '+(gap>0?'target':'stop');
 return {target:pct(target),stop:pct(stop),neither:pct(replays-decided),grossR:gross/replays,netR:net/replays,verdict,sessions:full.length,replays};
}

export function scanDaily(bars){
 if(bars.length<21)return {error:'Not enough daily candles.'};
 const c=bars.map(b=>b.c),n=c.length,last=c[n-1],avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const rsi=end=>{let up=0,down=0;for(let i=1;i<end;i++){const d=c[i]-c[i-1],g=Math.max(d,0),l=Math.max(-d,0);if(i<=14){up+=g/14;down+=l/14;}else{up=(up*13+g)/14;down=(down*13+l)/14;}}return down?100-100/(1+up/down):100;};
 const hits=[],flag=c.slice(-5);
 if(last>Math.max(...c.slice(-21,-1)))hits.push('20-day breakout');
 if(c[n-6]/c[n-16]>1.1&&Math.max(...flag)/Math.min(...flag)<=1.05)hits.push('Bull flag');
 if(c[n-2]<avg(c.slice(-21,-1))&&last>avg(c.slice(-20)))hits.push('Reclaimed 20-day average');
 const now=rsi(n),before=rsi(n-1);
 if(now<30)hits.push('Oversold');
 if(before<30&&last>c[n-2])hits.push('Oversold bounce');
 return {close:last,change:100*(last/c[n-2]-1),rsi:now,hits,thin:last<20||last*bars[n-1].v<5e7,asOf:ist(bars[n-1].t).slice(0,10)};
}

// The daily candle for a session can arrive a day late, so the latest one is rebuilt from its 5-minute candles.
async function afterMarket(cmd,load,date,today,say){
 const symbol=cmd.symbols[0],day=t=>ist(t).slice(0,10),upTo=rows=>normalize(rows).filter(b=>day(b.t)<=date);
 say(`Fetching a year of daily candles for ${symbol}`);
 const daily=upTo(await load(symbol,'1day',iso(Date.parse(date)-400*dms),date));
 say('Reading the latest session');
 const recent=upTo(await load(symbol,'5minute',iso(Date.parse(date)-7*dms),date)).filter(b=>{const m=minuteOf(b.t);return m>=555&&m<930;});
 const last=recent.length?day(recent.at(-1).t):null;
 const session=recent.filter(b=>day(b.t)===last);
 const bars=[...daily];
 let closed=true;
 if(last&&(!bars.length||day(bars.at(-1).t)<last)){
  bars.push({t:session[0].t,o:session[0].o,h:Math.max(...session.map(b=>b.h)),l:Math.min(...session.map(b=>b.l)),c:session.at(-1).c,v:session.reduce((s,b)=>s+b.v,0)});
  closed=last<today||minuteOf(session.at(-1).t)>=920;
 }
 say('Marking supports and resistances');
 const result=nextDay(bars,cmd.capital);
 // IST wall-clock time is passed as if it were UTC so the chart axis reads in IST.
 const candles=bars.slice(-90).map(b=>({time:day(b.t),open:b.o,high:b.h,low:b.l,close:b.c}));
 return {type:'skill',skill:'nextday',symbol,date,session:day(bars.at(-1).t),closed,capital:cmd.capital,candles,...result};
}

// load(symbol, interval, from, to) returns raw candle rows.
export async function runSkill(cmd,load,today,say=()=>{}){
 if(cmd.name==='help')return {type:'skill',skill:'help',commands};
 if(cmd.error)throw Error(cmd.error);
 if(!cmd.symbols.length)return {type:'clarify',questions:['Add a stock symbol, for example /'+cmd.name+' SPAL 10000']};
 if(!(cmd.capital>=100&&cmd.capital<=1e9))throw Error('Capital must be between ₹100 and ₹100 crore.');
 const date=cmd.date??today,since=iso(Date.parse(date)-60*dms);
 const upTo=rows=>normalize(rows).filter(b=>ist(b.t).slice(0,10)<=date);
 if(cmd.name==='scan'){
  const rows=[];
  for(const [n,symbol] of cmd.symbols.entries()){
   say(`Scanning daily candles for ${symbol} (${n+1} of ${cmd.symbols.length})`);
   try{rows.push({symbol,...scanDaily(upTo(await load(symbol,'1day',since,date)))});}catch(e){rows.push({symbol,error:e.message});}
  }
  return {type:'skill',skill:'scan',date,rows};
 }
 if(cmd.name==='nextday')return afterMarket(cmd,load,date,today,say);
 const symbol=cmd.symbols[0];say(`Fetching 5-minute candles for ${symbol}`);
 const bars=upTo(await load(symbol,'5minute',since,date));
 say(`Looking for an opening-range breakout on ${date}`);
 const session=bars.filter(b=>{const m=minuteOf(b.t);return ist(b.t).slice(0,10)===date&&m>=555&&m<930;});
 const entry=findEntry(session,date===today);
 // IST wall-clock time is passed as if it were UTC so the chart axis reads in IST.
 const candles=session.map(b=>({time:(b.t+19800000)/1000,open:b.o,high:b.h,low:b.l,close:b.c}));
 const out={type:'skill',skill:cmd.name,symbol,date,capital:cmd.capital,entry,candles};
 if(cmd.name==='entry'||entry.status!=='triggered')return out;
 say('Setting stop and target');
 out.plan=exitPlan(entry);
 if(cmd.name==='exit'||out.plan.refused)return out;
 say('Sizing the position and checking risk limits');
 out.size=positionSize(out.plan,cmd.capital);
 if(cmd.name==='risk'||cmd.name==='trade')out.risk=riskCheck(entry,out.plan,out.size,cmd.capital);
 if(cmd.name==='odds'||cmd.name==='trade')say('Replaying 10,000 trades from past sessions');
 if(cmd.name==='odds'||cmd.name==='trade')out.odds=odds(bars.filter(b=>ist(b.t).slice(0,10)<date),entry,out.plan,out.size.qty);
 return out;
}
