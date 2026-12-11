// All eleven analysis skills, judged as of one candle. Nothing after that candle is used for price rules.
// Pure: the server gathers the data, this only reads it.
import {findEntry,exitPlan,odds,scanDaily,positionSize,riskCheck} from './skills.mjs';
import {tradeSignals,scanSignal,alertSignal,overall} from './signals.mjs';
import {SKILLS} from './candlelist.mjs';

export {SKILLS};
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const IST=19800;
// Chart candles carry IST wall-clock seconds; the trading rules want real timestamps.
const toBar=b=>({t:(b.time-IST)*1000,o:b.open,h:b.high,l:b.low,c:b.close,v:b.volume});
const dayOf=time=>Math.floor(time/86400);

// session: today's 5-minute candles up to the one being judged. past and daily may include later days; they are cut here.
// outside: {news,analyst,insiders}, each {sentiment,title,why}. alerts: saved price alerts for this stock.
export function candleSkills({symbol,session,past=[],daily=[],capital,outside={},alerts=[]}){
 const now=session.at(-1),day=dayOf(now.time);
 const bars=session.filter(b=>dayOf(b.time)===day&&b.time%86400>=33300&&b.time%86400<55800).map(toBar);
 const out={},put=(id,sentiment,title,why)=>{out[id]={sentiment,title,why};};

 const entry=bars.length?findEntry(bars,true):{status:'nodata'};
 const plan=entry.status==='triggered'?exitPlan(entry):null;
 const size=plan&&!plan.refused?positionSize(plan,capital):null;
 const risk=size?riskCheck(entry,plan,size,capital):null;
 const chance=size?odds(past.filter(b=>dayOf(b.time)<day).map(toBar),entry,plan,size.qty):null;

 if(entry.status==='triggered')put('entry',now.close>=entry.price?'positive':'negative',now.close>=entry.price?'Breakout holding':'Breakout slipping',`Triggered ${entry.time} at ${money(entry.price)}; this candle closed ${money(now.close)}.`);
 else if(entry.status==='waiting')put('entry','neutral','No breakout yet',`Needs a close above ${money(entry.high)}, ${((entry.high/now.close-1)*100).toFixed(1)}% higher.`);
 else if(entry.status==='none')put('entry','negative','Breakout window missed','No close above the opening range before 14:45.');
 else put('entry','neutral','No opening range yet','Needs the first 15 minutes of trading.');

 const waiting=['neutral','No trade to judge','Waits for the entry skill to trigger.'];
 if(!plan){put('exit',...waiting);}
 else if(plan.refused)put('exit','negative','No sensible stop',plan.refused);
 else if(now.close<=plan.stop)put('exit','negative','Stop broken',`Closed ${money(now.close)}, stop was ${money(plan.stop)}.`);
 else if(now.close>=plan.target)put('exit','positive','Target reached',`Closed ${money(now.close)}, target was ${money(plan.target)}.`);
 else put('exit',now.close>=plan.entry?'positive':'neutral','Between stop and target',`Stop ${money(plan.stop)}, target ${money(plan.target)}.`);

 if(!size){put('size',...waiting);put('risk',...waiting);put('odds',...waiting);}
 else{
  put('size',size.qty?'positive':'negative',size.qty?`${size.qty} shares`:'Too expensive',size.qty?`Most you lose ${money(Math.round(size.maxLoss))}, limited by the ${size.limit}.`:'One share would break the 1% loss limit.');
  const broken=risk.checks.filter(c=>!c.ok);
  put('risk',broken.length?'negative':'positive',broken.length?'Blocked':'Passes',broken.length?broken.map(c=>c.name).join(', ')+'.':`All ${risk.checks.length} safety checks pass.`);
  if(chance.refused)put('odds','neutral','Not enough history',chance.refused);
  else put('odds',chance.netR>.05?'positive':chance.netR<-.05?'negative':'neutral',chance.verdict,`${chance.target.toFixed(0)}% hit target, ${chance.stop.toFixed(0)}% hit stop; ${chance.netR.toFixed(2)}R after charges.`);
 }

 if(!size)put('trade',entry.status==='none'?'negative':'neutral','No ticket',plan?.refused??'No entry has triggered, so there is nothing to buy on paper.');
 else{
  const mood=overall(tradeSignals({entry:{...entry,last:now.close},plan,size,risk,odds:chance}));
  put('trade',mood.tone==='good'?'positive':mood.tone==='bad'?'negative':'neutral',mood.label,`${mood.up} points for, ${mood.down} against.`);
 }

 // The daily rules, with today counted only as far as this candle.
 const soFar={t:(day*86400-IST+33300)*1000,o:bars[0]?.o??now.open,h:Math.max(...bars.map(b=>b.h),now.high),l:Math.min(...bars.map(b=>b.l),now.low),c:now.close,v:bars.reduce((s,b)=>s+b.v,0)};
 const scan=scanDaily([...daily.filter(b=>dayOf(b.time)<day).map(toBar),soFar]);
 if(scan.error)put('scan','neutral','Not enough history',scan.error);
 else{const s=scanSignal({symbol,...scan,thin:false});put('scan',s.sentiment,scan.hits.length?scan.hits.join(', '):'No daily setup',s.why);}

 const mine=alerts.filter(a=>a.symbol===symbol);
 const crossed=mine.find(a=>a.side==='above'?now.high>=a.price&&now.open<a.price:now.low<=a.price&&now.open>a.price);
 if(crossed)put('alerts',crossed.side==='above'?'positive':'negative','Alert level crossed',`This candle went ${crossed.side} ${money(crossed.price)}.`);
 else if(mine.length){const near=[...mine].sort((a,b)=>Math.abs(a.price-now.close)-Math.abs(b.price-now.close))[0];put('alerts','neutral','Alert waiting',alertSignal({...near,hit:null},now.close).why);}
 else put('alerts','neutral','No alerts set',`Set one with /alerts ${symbol} above PRICE.`);

 for(const id of ['news','analyst','insiders'])out[id]=outside[id]??{sentiment:'neutral',title:'Not checked',why:'No data for this skill.'};
 return SKILLS.map(([id,label])=>({id,label,...out[id]}));
}
// "Skills" that had nothing to judge do not water down the count.
export function tally(skills){
 const idle=/^(No trade to judge|No ticket|No alerts set|Not checked|Not researched|Researching|Skipped)/;
 return overall(skills.filter(s=>!(s.sentiment==='neutral'&&idle.test(s.title))));
}
