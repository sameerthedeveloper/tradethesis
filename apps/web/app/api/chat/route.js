import {literal,validate,compare} from '@tradethesis/core/planner.mjs';
import {presets,normalize,ist} from '@tradethesis/core/engine.mjs';
import {parseCommand,runSkill} from '@tradethesis/core/skills.mjs';
import {instruments,history,growwEnabled,quote,match} from '@tradethesis/core/groww.mjs';
import {demoRows} from '@tradethesis/core/demo.mjs';
import {claudeExtract,claudeExplain,claudeChat,claudeStrategy,claudeResearch,claudeAvailable,claudeSentiment,withTerse} from '@tradethesis/core/claude.mjs';
import {aiName} from '@tradethesis/core/ai.mjs';
import {backtests,priceAnalysis,summarise,adjustSplits} from '@tradethesis/core/report.mjs';
import {findings} from '@tradethesis/core/signals.mjs';
import {addSentiment} from '@tradethesis/core/sentiment.mjs';
import {news,alerts,broker,load} from '@tradethesis/core/extra.mjs';
import {nextWorkingDay,decide} from '@tradethesis/core/nextday.mjs';
import {notesFor,cited} from '@tradethesis/core/brain.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const maxDuration=60;
export const dynamic='force-dynamic';
const matchStrategy=text=>{const s=text.toLowerCase();
 if(/\borb\b|opening.range/.test(s))return 'orb';
 if(/previous.session high|previous.day high/.test(s))return 'prevHigh';
 if(/\bvwap\b/.test(s))return 'vwap';
 if(/moving average|20.day average/.test(s))return 'reclaim';
 if(/20.day.{0,20}breakout/.test(s))return 'breakout';
 return null;
};
const completed=(rows,interval)=>rows.filter(r=>Date.now()-normalize([r])[0].t>=(interval==='5minute'?300000:86400000));
const livePrice=async symbol=>{
 if(!growwEnabled())throw Error('This needs live Groww prices. Add your Groww credentials to .env.local.');
 const q=await quote(await match(symbol,'NSE'));if(!Number.isFinite(q.price))throw Error('No live price for '+symbol+'.');return q.price;
};
// The combo skill. Backtest and price need candles; fundamentals and news are added when reachable.
async function report(args,mode,say){
 const [first,second]=args.trim().split(/[\s,]+/),symbol=(first??'').toUpperCase(),capital=Number(second)||10000;
 if(!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol))return {type:'clarify',questions:['Add a stock symbol, for example /report RELIANCE']};
 if(!(capital>=100&&capital<=1e9))throw Error('Capital must be between ₹100 and ₹100 crore.');
 const demo=mode==='demo';
 if(!demo&&!growwEnabled())throw Error('Groww is not configured. Set GROWW_TOTP_TOKEN and GROWW_TOTP_SECRET in .env.local.');
 const today=ist(Date.now()).slice(0,10);
 say(`Downloading daily candles for ${symbol}`);
 const instrument=demo?null:await match(symbol,'NSE'),company=instrument?.name||symbol;
 const rows=demo?demoRows('1day'):await history(instrument,new Date(Date.parse(today)-(3*365+430)*86400000).toISOString().slice(0,10),today,'1day');
 const {bars}=adjustSplits(normalize(rows).filter(b=>Date.now()-b.t>=86400000));
 say('Backtesting seven strategies');
 const tests=backtests(bars,capital);
 say('Analysing price and trend');
 const price=priceAnalysis(bars);
 const judge=claudeAvailable()?titles=>claudeSentiment(company,titles):null;
 let fundamentals={error:demo?'Skipped for demo data.':'Needs Claude Code or ChatGPT for web search.'},news_={error:demo?'Skipped for demo data.':null,items:[]};
 if(!demo){
  // Each part may fail on its own without losing the rest of the report.
  if(judge){
   say(`Researching ${company} fundamentals on the web. This can take a minute`);
   try{const markdown=await claudeResearch('fundamentals',symbol,company);fundamentals={markdown,...await addSentiment(findings(markdown),judge)};}
   catch(e){fundamentals={error:e.message};}
  }
  say(`Reading this week's news about ${company}`);
  try{news_=await addSentiment((await news(company)).slice(0,8),judge);}catch(e){news_={items:[],error:e.message};}
 }
 say('Writing the report');
 const data={symbol,company,capital,date:today,source:demo?'Synthetic data':'Groww',tests,price,fundamentals,news:news_};
 return {type:'skill',skill:'report',...data,summary:summarise(data)};
}
// The other five skills. Pack names such as /india-news work too.
async function extra(name,args,say){
 const card=data=>({type:'skill',skill:name,...data});
 if(name==='alerts'){
  say('Checking your alerts against live prices');
  const message=await alerts(args,livePrice),list=(await load()).alerts,prices={};
  for(const symbol of new Set(list.map(a=>a.symbol)))prices[symbol]=await livePrice(symbol).catch(()=>null);
  return card({message,alerts:list,prices});
 }
 if(name==='broker'){
  say('Opening your paper account');
  const message=await broker(args,{price:livePrice,today:ist(Date.now()).slice(0,10),ticket:async a=>{
   const t=await skill('/trade '+a,'groww',say);if(t.type!=='skill')throw Error('Add a stock symbol, for example /broker SPAL 10000');return t;
  }});
  const {pending,positions,log}=await load(),prices={};
  if(positions.length)say('Getting live prices for your positions');
  for(const p of positions)prices[p.symbol]=await livePrice(p.symbol).catch(()=>null);
  return card({message,pending,positions,log:log.slice(-8).reverse(),prices});
 }
 const symbol=args.trim().split(/[\s,]+/)[0].toUpperCase();
 if(!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol))return {type:'text',value:`Add a stock symbol, for example \`/${name} RELIANCE\``};
 say(`Looking up ${symbol}`);
 const company=(await instruments().catch(()=>[])).find(i=>i.exchange==='NSE'&&i.trading_symbol===symbol)?.name||symbol;
 const judge=claudeAvailable()?titles=>claudeSentiment(company,titles):null;
 if(name==='news'){
  say(`Searching Google News for ${company}`);
  const items=await news(company);
  if(items.length)say(`Judging the sentiment of ${items.length} headlines`);
  return card({symbol,company,...await addSentiment(items,judge)});
 }
 if(!claudeAvailable())throw Error('This skill needs Claude Code or ChatGPT for web search.');
 say(`Searching the web for ${company} ${name==='analyst'?'quarterly results':'insider trades'}. This can take a minute`);
 const markdown=await claudeResearch(name,symbol,company),points=findings(markdown);
 if(points.length)say(`Judging the sentiment of ${points.length} findings`);
 return card({symbol,company,markdown,...await addSentiment(points,judge)});
}
// The next day the market opens: today if it is a weekday and not yet 09:15, otherwise the next working day.
function tradingDay(session,demo){
 if(demo)return nextWorkingDay(session);
 const now=ist(Date.now()),day=now.slice(0,10),weekday=new Date(day+'T00:00:00Z').getUTCDay()%6!==0;
 if(day>session&&weekday&&now.slice(11)<'09:15')return day;
 return nextWorkingDay(day>session?day:session);
}
// /plan is /nextday plus this week's headlines, a next working day and a verdict.
async function withNews(result,demo,say){
 const company=(await instruments().catch(()=>[])).find(i=>i.exchange==='NSE'&&i.trading_symbol===result.symbol)?.name||result.symbol;
 let items={items:[],method:'keywords'},error=null;
 // Real headlines are never mixed with made-up prices.
 if(demo)error='Headlines are skipped for demo data.';
 else try{
  say(`Reading this week's news about ${company}`);
  const found=await news(company);
  if(found.length)say(`Judging the sentiment of ${found.length} headlines`);
  items=await addSentiment(found,claudeAvailable()?titles=>claudeSentiment(company,titles):null);
 }catch(e){error=e.message;}
 const story={...items,error};
 return {...result,skill:'plan',company,news:story,nextDate:tradingDay(result.session,demo),...decide(result,story)};
}
async function skill(message,mode,say){
 const combo=message.trim().match(/^\/(?:india-)?report\b\s*(.*)$/is);
 if(combo)return report(combo[1],mode,say);
 const other=message.trim().match(/^\/(?:india-)?(news|alerts|analyst|insiders|broker)\b\s*(.*)$/is);
 if(other)return extra(other[1].toLowerCase(),other[2],say);
 const planned=/^\/plan\b/i.test(message.trim());
 if(planned)message=message.trim().replace(/^\/plan\b/i,'/nextday');
 message=message.replace(/^\/india-(entry|exit|risk)\b/i,'/$1');
 const demo=mode==='demo';
 // The synthetic fixture ends in November 2025, so demo skills default to its last session.
 const today=demo?ist(normalize(demoRows('1day')).at(-1).t).slice(0,10):ist(Date.now()).slice(0,10);
 const cmd=parseCommand(message,today)??{name:'help'};
 if(!demo&&cmd.name!=='help'&&!growwEnabled())throw Error('Groww is not configured. Set GROWW_TOTP_TOKEN and GROWW_TOTP_SECRET in .env.local.');
 const load=demo?async(_,interval)=>demoRows(interval):async(symbol,interval,from,to)=>completed(await history(await match(symbol,'NSE'),from,to,interval),interval);
 const result=await runSkill(cmd,load,today,say);
 // Made-up days are always complete.
 const fixed={...result,...(demo&&result.skill==='nextday'&&{closed:true}),source:demo?'Synthetic data':'Groww'};
 return planned&&fixed.skill==='nextday'?withNews(fixed,demo,say):fixed;
}
// A message that already says everything runs directly, without asking Claude what it means.
const complete=message=>!/\?\s*$/.test(message)&&!validate(literal(message)).questions.length;
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 let x;
 try{x=await input(req,24000);}catch(e){return json({error:e.message||'Unable to read that request.'},400);}
 const handle=say=>withTerse(x?.terse!==false,()=>answer(x,say));
 if(x?.stream!==true)return handle(()=>{});
 // One JSON object per line: each step as it starts, then the result.
 const encoder=new TextEncoder();
 return new Response(new ReadableStream({async start(controller){
  const push=data=>{try{controller.enqueue(encoder.encode(JSON.stringify(data)+'\n'));}catch{}};
  const response=await handle(step=>push({step}));
  push({result:await response.json(),ok:response.ok});
  try{controller.close();}catch{}
 }}),{headers:{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'}});
}
async function answer(x,say){
 try {
  if(typeof x.message!=='string'||!x.message.trim()||x.message.length>4000||!['demo','groww'].includes(x.mode))return json({error:'Enter a short request and choose a data source.'},400);
  let message=x.message.trim(),interpreted=null;
  const turns=(Array.isArray(x.history)?x.history:[]).slice(-8).map(h=>({role:h?.role==='user'?'user':'assistant',text:String(h?.text??'').slice(0,700)}));
  const pasted=/\/\/@version|\bstrategy\s*\(|\bta\.[a-z]+\(/.test(message);
  if(x.useClaude===true&&pasted){say(aiName()+' is converting your Pine Script into rules');return json({type:'strategy',...await claudeStrategy(message)});}
  const startsRequest=/^(?:please\s+)?(?:paper\s+)?(?:backtest|simulate)\b/i.test(message);
  if(x.useClaude===true&&!message.startsWith('/')&&!complete(message)&&(turns.length||!startsRequest)){
   say(aiName()+' is working out what you are asking');
   const notes=await notesFor(message).catch(()=>[]);
   if(notes.length)say(`Reading your notes: ${notes.map(n=>n.title).join(', ')}`);
   const reply=await claudeChat(message,turns,ist(Date.now()).slice(0,10),notes);
   if(typeof reply.build==='string'){say(aiName()+' is turning your idea into strategy rules');return json({type:'strategy',...await claudeStrategy(reply.build)});}
   if(typeof reply.run!=='string'){
    const {text,sources}=cited(String(reply.reply||'I did not catch that. Try “Backtest SPAL, 10 shares, for a year”.'),notes);
    return json({type:'text',value:text,sources});
   }
   message=interpreted=reply.run.slice(0,1000);
   say(`Running: ${interpreted}`);
  }
  if(message.startsWith('/'))return json({...await skill(message,x.mode,say),interpreted});
  const f=literal(message);let fields={...f,extractedBy:'Local parser'};
  // Claude Code is only asked to fill gaps the local parser could not.
  if(x.useClaude===true&&!interpreted&&validate(fields).questions.length){
   say(aiName()+' is reading the details of your request');
   const ai=await claudeExtract(message);
   if(ai)fields={...fields,...Object.fromEntries(['stock','exchange','quantity','budget','from','to','start','end'].filter(k=>ai[k]!=null).map(k=>[k,ai[k]])),extractedBy:'Local parser + Claude Code'};
  }
  const {plan,questions}=validate(fields);
  if(questions.length)return json({type:'clarify',questions,fields,interpreted});
  const requested=matchStrategy(message);
  if(requested&&plan.start!=null&&presets[requested].interval==='1day')return json({type:'clarify',questions:['That strategy uses daily closes. Remove the intraday time window or pick an intraday preset.'],fields});
  if(requested)plan.strategy=requested;
  else if(/\b(?:using|strategy:)\s+\S/i.test(message))return json({type:'clarify',questions:['That strategy is not in the verified presets. Choose a listed strategy or remove its name to compare presets.'],fields});
  let getRows,source,snapshot=null;
  if(x.mode==='demo'){getRows=async k=>demoRows(k);source='Synthetic demo';}
  else{
   if(!growwEnabled())throw Error('Groww is not configured. Set GROWW_TOTP_TOKEN and GROWW_TOTP_SECRET in .env.local.');
   say(`Finding ${plan.stock.toUpperCase()} on ${plan.exchange}`);
   const q=plan.stock.toUpperCase(), pool=(await instruments()).filter(i=>i.exchange===plan.exchange&&(i.trading_symbol===q||i.name?.toUpperCase().includes(q)));
   const i=pool.find(i=>i.trading_symbol===q);
   if(!i)return json({type:'clarify',questions:[pool.length?'Choose the exact trading symbol.':'No exact symbol found on that exchange.'],fields,choices:pool.slice(0,6)});
   source='Groww historical candles';getRows=async k=>{say(`Downloading ${k==='1day'?'daily':'5-minute'} candles for ${i.trading_symbol}`);return completed(await history(i,plan.from,plan.to,k),k);};
   snapshot=await quote(i).catch(()=>null);
  }
  say('Backtesting strategies and ranking them');
  const result=await compare(plan,getRows,source);
  if(x.useClaude===true)say(aiName()+' is explaining the result');
  const commentary=x.useClaude===true?await claudeExplain(message,result).catch(e=>e.message):null;
  return json({type:'backtest',...result,snapshot,commentary,interpreted});
 }catch(e){return json({error:e.message||'Unable to run research.'},400);}
}
