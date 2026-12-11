// The three skills that look beyond the price: news, quarterly results and insider trades.
// They are the same for every candle, so they are fetched once and reused.
import {news} from '@tradethesis/core/extra.mjs';
import {claudeResearch,claudeSentiment} from '@tradethesis/core/claude.mjs';
import {addSentiment} from '@tradethesis/core/sentiment.mjs';
import {overall,findings} from '@tradethesis/core/signals.mjs';

const say=(sentiment,title,why)=>({sentiment,title,why});
const verdict=(items,noun)=>{
 const mood=overall(items),first=items.find(i=>i.sentiment===(mood.tone==='bad'?'negative':'positive'))??items[0];
 return say(mood.tone==='good'?'positive':mood.tone==='bad'?'negative':'neutral',`${mood.label} ${noun}`,`${mood.up} good, ${mood.down} bad. ${first.title.slice(0,140)}`);
};
const store=new Map();
// Starts the work and returns at once; a later candle picks up the answer.
function later(key,ms,work){
 let e=store.get(key);
 if(!e||e.until<Date.now()){
  e={until:Date.now()+ms};store.set(key,e);
  work().then(v=>{e.value=v;},error=>{e.value=say('neutral','Not checked',error.message);e.until=Date.now()+60000;});
 }
 return e;
}
async function headlines(name,ai){
 const found=(await news(name)).slice(0,8);
 if(!found.length)return say('neutral','No recent news','Nothing in the last 7 days.');
 const {items}=await addSentiment(found,ai?titles=>claudeSentiment(name,titles):null);
 return verdict(items,'news');
}
async function research(kind,symbol,name){
 const items=findings(await claudeResearch(kind,symbol,name));
 if(!items.length)return say('neutral','Nothing found','The search returned no findings.');
 return verdict((await addSentiment(items,titles=>claudeSentiment(name,titles))).items,kind==='analyst'?'results':'insider activity');
}
// ai: the person has asked for Claude, so tokens may be spent.
export async function outside({symbol,name,simulated,ai}){
 if(simulated){const skipped=say('neutral','Skipped on demo data','Real news is never mixed with made-up prices.');return {news:skipped,analyst:skipped,insiders:skipped};}
 const entry=later(symbol+':news:'+ai,5*60000,()=>headlines(name,ai));
 const out={news:entry.value??say('neutral','Researching','Reading headlines.')};
 for(const kind of ['analyst','insiders']){
  const known=store.get(symbol+':'+kind),fresh=known&&known.until>Date.now();
  out[kind]=!fresh&&!ai?say('neutral','Not researched','Tap Ask Claude, or switch Claude on, to search the web.')
   :later(symbol+':'+kind,6*3600000,()=>research(kind,symbol,name)).value??say('neutral','Researching','Claude is searching the web. A later candle will show it.');
 }
 // Headlines usually arrive within a moment, so the first candle waits briefly for them.
 for(let i=0;i<20&&!entry.value;i++)await new Promise(r=>setTimeout(r,150));
 if(entry.value)out.news=entry.value;
 return out;
}
