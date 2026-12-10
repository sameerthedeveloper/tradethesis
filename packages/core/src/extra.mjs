// The remaining india-day-trader skills: news, analyst, insiders, alerts and a paper-only broker.
// Nothing here can place a real order.
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {dataDir} from './datadir.mjs';
import {charges} from './skills.mjs';

const dir=dataDir;
const empty=()=>({alerts:[],pending:null,positions:[],log:[]});
export async function load(){
 try{return {...empty(),...JSON.parse(await readFile(join(dir(),'paper.json'),'utf8'))};}
 catch(e){if(e.code==='ENOENT')return empty();throw Error('Could not read .data/paper.json.');}
}
async function save(state){
 await mkdir(dir(),{recursive:true});
 const file=join(dir(),'paper.json');await writeFile(file+'.tmp',JSON.stringify(state,null,1));await rename(file+'.tmp',file);
}
// One change at a time, so a background alert check cannot overwrite an approval.
let queue=Promise.resolve();
const update=fn=>{const run=queue.then(async()=>{const s=await load(),out=await fn(s);await save(s);return out;});queue=run.catch(()=>{});return run;};
const rupees=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});

const decode=s=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&');
export function parseNews(xml){
 const tag=(item,name)=>decode(item.match(new RegExp('<'+name+'[^>]*>([\\s\\S]*?)</'+name+'>'))?.[1]??'').trim();
 return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([,i])=>{const source=tag(i,'source'),title=tag(i,'title');return {title:source&&title.endsWith(' - '+source)?title.slice(0,-source.length-3):title,source,link:tag(i,'link'),date:new Date(tag(i,'pubDate'))};}).filter(n=>n.title&&n.link.startsWith('https://')&&!Number.isNaN(+n.date)).sort((a,b)=>b.date-a.date);
}
// Headline words that usually mean a price gap is possible.
const gapRisk=/\b(results?|earnings|dividend|bonus|split|buyback|merger|acqui\w+|rating|downgrade|upgrade|sebi|penalty|default|insolvency|fraud|raid|resign\w*)\b/i;
export async function news(name,fetcher=fetch){
 const q=encodeURIComponent('"'+name+'" share when:7d');
 const r=await fetcher('https://news.google.com/rss/search?q='+q+'&hl=en-IN&gl=IN&ceid=IN%3Aen',{signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Google News returned HTTP '+r.status+'.');
 const items=parseNews(await r.text()).slice(0,12);
 return items.map(n=>({title:n.title,source:n.source,link:n.link,date:n.date.toISOString(),risk:gapRisk.test(n.title)}));
}

// "/alerts SPAL above 250", "/alerts SPAL below 200", "/alerts clear [SPAL]", "/alerts"
export async function alerts(args,price){
 const words=args.trim().toUpperCase().split(/\s+/).filter(Boolean);
 if(words[0]==='CLEAR')return update(s=>{const before=s.alerts.length;s.alerts=words[1]?s.alerts.filter(a=>a.symbol!==words[1]):[];return `Removed ${before-s.alerts.length} alert(s).`;});
 const m=args.trim().match(/^([A-Z0-9&-]{1,20})\s+(above|below)\s+(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)$/i);
 if(m){
  const alert={symbol:m[1].toUpperCase(),side:m[2].toLowerCase(),price:Number(m[3].replaceAll(',','')),hit:null};
  const now=await price(alert.symbol);
  await update(s=>{if(s.alerts.length>=20)throw Error('You already have 20 alerts. Use /alerts clear.');s.alerts.push(alert);});
  return `Alert set: **${alert.symbol} ${alert.side} ${rupees(alert.price)}**. It is ${rupees(now)} now. The app checks every minute while it is open.`;
 }
 if(words.length)return 'Use `/alerts SPAL above 250`, `/alerts SPAL below 200`, `/alerts clear`, or just `/alerts`.';
 await checkAlerts(price);
 const s=await load();
 if(!s.alerts.length)return 'No alerts yet. Set one with `/alerts SPAL above 250`.';
 return '**Your alerts**\n\n'+s.alerts.map(a=>`- ${a.symbol} ${a.side} ${rupees(a.price)} — ${a.hit?`**rang** at ${rupees(a.hit.price)} on ${a.hit.at}`:'waiting'}`).join('\n');
}
// Each alert rings once. Returns the ones that rang just now.
export async function checkAlerts(price){
 const waiting=(await load()).alerts.filter(a=>!a.hit);
 const prices=new Map();
 for(const symbol of new Set(waiting.map(a=>a.symbol))){try{prices.set(symbol,await price(symbol));}catch{}}
 if(!prices.size)return [];
 return update(s=>s.alerts.flatMap(a=>{
  const p=prices.get(a.symbol);
  if(a.hit||p==null||(a.side==='above'?p<a.price:p>a.price))return [];
  a.hit={price:p,at:new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})};
  return [`${a.symbol} is ${rupees(p)}, ${a.side} your ${rupees(a.price)} alert.`];
 }));
}

// Paper broker. An order needs a passing risk check today, then your explicit "approve".
export async function broker(args,{ticket,price,today}){
 const word=args.trim().toLowerCase();
 if(word==='approve'){
  return update(s=>{
   const p=s.pending;
   if(!p)return 'Nothing is waiting for approval. Create a ticket with `/broker SPAL 10000`.';
   s.pending=null;
   if(p.date!==today)return 'That ticket is from an earlier day, so it was discarded. Create a new one.';
   if(s.positions.some(x=>x.symbol===p.symbol))return `You already hold ${p.symbol} on paper.`;
   s.positions.push(p);s.log.push({date:today,action:'BUY',symbol:p.symbol,qty:p.qty,price:p.entry});
   return `**Paper fill:** bought ${p.qty} ${p.symbol} at ${rupees(p.entry)}. Stop ${rupees(p.stop)}, target ${rupees(p.target)}. No real order was sent.`;
  });
 }
 if(word==='cancel')return update(s=>{const had=!!s.pending;s.pending=null;return had?'Ticket discarded.':'No ticket to discard.';});
 if(word==='flatten'){
  const held=(await load()).positions;
  if(!held.length)return 'No open paper positions.';
  const prices=new Map();for(const p of held)prices.set(p.symbol,await price(p.symbol));
  return update(s=>{
   const lines=s.positions.filter(p=>prices.has(p.symbol)).map(p=>{const exit=prices.get(p.symbol),net=(exit-p.entry)*p.qty-charges(p.qty,p.entry,exit);s.log.push({date:today,action:'SELL',symbol:p.symbol,qty:p.qty,price:exit,net});return `- Sold ${p.qty} ${p.symbol} at ${rupees(exit)}: **${rupees(net)}** after charges`;});
   s.positions=s.positions.filter(p=>!prices.has(p.symbol));
   return '**Closed paper positions**\n\n'+lines.join('\n');
  });
 }
 if(!word){
  const s=await load();
  const held=s.positions.map(p=>`- ${p.qty} ${p.symbol} bought at ${rupees(p.entry)} (stop ${rupees(p.stop)}, target ${rupees(p.target)})`);
  const log=s.log.slice(-6).reverse().map(l=>`- ${l.date} ${l.action} ${l.qty} ${l.symbol} at ${rupees(l.price)}${l.net==null?'':`, net ${rupees(l.net)}`}`);
  return `**Paper broker**\n\nOpen positions:\n\n${held.join('\n')||'- none'}\n\nRecent activity:\n\n${log.join('\n')||'- none'}\n\nCommands: \`/broker SPAL 10000\`, \`/broker approve\`, \`/broker cancel\`, \`/broker flatten\`. Stops and targets are not triggered automatically.`;
 }
 const t=await ticket(args);
 if(t.date!==today)return 'The paper broker only takes today’s trades. Use `/trade` to study an earlier day.';
 if(t.entry?.status!=='triggered')return `No ticket for **${t.symbol}**: the opening-range breakout has not triggered today.`;
 if(!t.risk?.pass)return `**Blocked** by the risk check: ${t.plan?.refused??t.risk?.checks.filter(c=>!c.ok).map(c=>c.name).join(', ')}.`;
 await update(s=>{s.pending={symbol:t.symbol,date:today,qty:t.size.qty,entry:t.plan.entry,stop:t.plan.stop,target:t.plan.target};});
 return `**Paper order ticket** (risk check passed)\n\n- BUY ${t.size.qty} ${t.symbol} at ${rupees(t.plan.entry)}\n- Stop ${rupees(t.plan.stop)}, target ${rupees(t.plan.target)}\n- Most you lose: ${rupees(t.size.maxLoss)}\n\nType \`/broker approve\` to fill it on paper, or \`/broker cancel\`.`;
}
