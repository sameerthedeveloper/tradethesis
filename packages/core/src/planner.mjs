import {backtest, normalize, presets, ist} from './engine.mjs';
import {readWhen,readTimes} from './when.mjs';
const dms=86400000;
export const SAMPLE='Backtest RELIANCE, 10 shares, from 2025-09-01 to 2025-10-24.';
const exactDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const iso=d=>new Date(d).toISOString().slice(0,10);
const minutes=s=>{const m=String(s||'').trim().match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i);if(!m)return null;let h=+m[1],l=+m[2];if(l>59||h>23||(m[3]&&(h<1||h>12)))return null;if(m[3])h=h%12+(m[3].toLowerCase()==='pm'?12:0);return h*60+l;};
export function literal(text,today=ist(Date.now()).slice(0,10)){
 const when=readWhen(text,today);
 const qty=text.match(/\b(\d[\d,]*)\s*(?:shares?|units?|qty)\b/i)||text.match(/\b(?:qty|quantity)\s*[:=]?\s*(\d[\d,]*)/i);
 const amount=text.match(/(?:₹|\bINR\s*|\bRs\.?\s*)(\d[\d,]*(?:\.\d{1,2})?)\s*([kK]\b)?/i)||text.match(/\b(\d[\d,]*(?:\.\d{1,2})?)\s*([kK])?\s*(?:Rs\b|INR\b|rupees\b|₹)/i)||text.match(/\b(?:capital|budget)\s*(?:of|is|:|=)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*([kK]\b)?/i);
 const times=readTimes(text);
 const exchange=text.match(/\b(NSE|BSE)\b/i)?.[0]?.toUpperCase()||'NSE';
 let stock=text.match(/(?:₹|\bINR\s*|\bRs\.?\s*)[\d,.]+\s*k?\s+(?:worth\s+)?(?:of|in)\s+(?:NSE:|BSE:)?([\p{L}\d&._-]+(?:\s+[\p{L}\d&._-]+)*?)(?=,|\s+(?:from|between|during|using)\b|$)/iu)?.[1]||text.match(/\b(?:buy|take|simulate)\s+\d[\d,]*\s+shares?\s+(?:of|in)\s+([^,]+?)(?=,|\s+from\b|$)/i)?.[1]||text.trim().match(/^(?:(?:please\s+)?(?:paper\s+backtest|backtest|analy[sz]e|test)\s+)(?:NSE[: ]|BSE[: ])?(.+?)(?=,|\s+(?:with|for|from|buy|over|during|since|in|on|today|yesterday|last|past|this)\b|[.]?$)/i)?.[1];
 if(!stock)stock=text.trim().match(/^(.+?)(?=,|\s+\d[\d,]*\s+shares?\b|\s+[₹]|\s+from\b)/i)?.[1];
 return {stock:stock?.trim(),exchange,quantity:qty?Number(qty[1].replaceAll(',','')):undefined,budget:amount?Number(amount[1].replaceAll(',',''))*(amount[2]?1000:1):undefined,from:when.from,to:when.to,period:when.phrase,start:times[0],end:times[1]};
}
export function validate(f, today=ist(Date.now()).slice(0,10)){
 const questions=[];
 if(typeof f.stock!=='string'||!/^[\p{L}\d][\p{L}\d &._-]{0,63}$/u.test(f.stock))questions.push('Which stock or company should I test?');
 if(!['NSE','BSE'].includes(f.exchange))questions.push('Which exchange: NSE or BSE?');
 const quantity=Number(f.quantity),budget=Number(f.budget);
 if(f.quantity!=null&&f.budget!=null)questions.push('Specify shares or an INR amount, not both.');
 else if(!(Number.isInteger(quantity)&&quantity>=1&&quantity<=1e6)&&!(Number.isFinite(budget)&&budget>=1&&budget<=1e9))questions.push('How many shares, or how much in rupees per paper trade?');
 // One date means: rank strategies on the 60 days before it, then run them on that day.
 const day=f.from&&(!f.to||f.to===f.from)?f.from:null;
 let {from,to}=f;
 if(day){
  if(!exactDate(day)||day>today)questions.push('Give a date that is today or earlier.');
  else{from=iso(Date.parse(day)-60*dms);to=day;}
 }else if(!exactDate(from)||!exactDate(to)||from>=to||to>today||Date.parse(to)-Date.parse(from)>366*dms)questions.push('Give one date, or two historical dates as YYYY-MM-DD, in order, no more than one year apart.');
 const timed=!!(day||f.start||f.end),start=minutes(f.start||(day&&!f.end?'09:15':null)),end=minutes(f.end||(day&&!f.start?'15:00':null));
 if(timed&&(start==null||end==null||start<555||end>900||end-start<10||start%5||end%5))questions.push('Use an IST window in 5-minute steps between 09:15 and 15:00, at least 10 minutes long.');
 return {questions,plan:questions.length?null:{stock:f.stock,exchange:f.exchange,quantity:Number.isFinite(quantity)?quantity:null,budget:Number.isFinite(budget)?budget:null,from,to,day,start:timed?start:null,end:timed?end:null,period:f.period,extractedBy:f.extractedBy}};
}
export async function compare(plan,getRows,source){
 const split=plan.day?iso(Date.parse(plan.day)-dms):iso(Date.parse(plan.from)+Math.floor((Date.parse(plan.to)-Date.parse(plan.from))/dms*.7)*dms);
 const checkFrom=iso(Date.parse(split)+dms);
 const ids=plan.strategy?[plan.strategy]:plan.start===null?['orb','breakout','reclaim']:['orbVolume','orb','prevHigh','vwap'];
 const byInterval=new Map();
 for(const id of ids){const k=presets[id].interval;if(!byInterval.has(k))byInterval.set(k,normalize(await getRows(k)));}
 const results=[];
 for(const strategy of ids){
  const bars=byInterval.get(presets[strategy].interval),summary=[];
  for(const [from,to] of [[plan.from,split],[checkFrom,plan.to]]){
   const usable=b=>{const t=ist(b.t),d=t.slice(0,10),m=minutes(t.slice(11));return d>=from&&d<=to&&(presets[strategy].interval==='1day'||(m>=(plan.start??555)&&m<(plan.end??900)));};
   if(!bars.some(usable)){summary.push(null);continue;}
   const a=backtest(bars,{strategy,from,to,cash:plan.budget??100000,quantity:plan.quantity??1,budgetSizing:!!plan.budget,windowStart:plan.start??555,windowEnd:plan.end??900});
   summary.push({trades:a.trades.length,winRate:a.winRate,net:a.net,maxDrawdownPct:a.maxDrawdownPct,returnPct:a.returnPct,warnings:a.warnings,...(plan.day&&from===plan.day?{list:a.trades.map(t=>({entryTime:ist(t.entryTime),exitTime:ist(t.exitTime),entry:t.entry,exit:t.exit,quantity:t.quantity,reason:t.reason,net:t.net}))}:{})});
  }
  results.push({strategy,name:presets[strategy].name,calibration:summary[0],holdout:summary[1],description:presets[strategy].description});
 }
 const ranked=results.filter(x=>x.calibration?.trades>=10).sort((a,b)=>b.calibration.net-a.calibration.net);
 const rSource=byInterval.get('5minute')||normalize(await getRows('5minute'));
 const eligible=rSource.filter(b=>{const t=ist(b.t),d=t.slice(0,10),m=minutes(t.slice(11));return d>=plan.from&&d<=plan.to&&m>=(plan.start??555)&&m<(plan.end??900);});
 const lastDate=plan.day??(eligible.at(-1)?ist(eligible.at(-1).t).slice(0,10):null);
 const replay=eligible.filter(b=>ist(b.t).slice(0,10)===lastDate).map(b=>({timestamp:ist(b.t),open:b.o,high:b.h,low:b.l,close:b.c}));
 return {plan,source,split,checkFrom,results,replay,leader:ranked[0]?.strategy??null,note:'Calibration requires at least 10 trades to rank by net P&L. Holdout is displayed separately and not used to choose the leader. Results are simulations, not forecasts.'};
}
