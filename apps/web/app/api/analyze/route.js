import {claudeAnalyze,claudeAvailable,withTerse} from '@tradethesis/core/claude.mjs';
import {marketFacts} from '@tradethesis/core/live.mjs';
import {news} from '@tradethesis/core/extra.mjs';
import {pages} from '@tradethesis/core/brain.mjs';
import {topicsFor} from '@tradethesis/core/topics.mjs';
import {aiName} from '@tradethesis/core/ai.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
import {cleanSymbol,find,candles,latest} from '../../../lib/market.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=120;
// POST {symbol, question?, terse?}: the AI's reading of the stock as it stands now.
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const body=await input(req,2048),symbol=cleanSymbol(body.symbol),question=String(body.question??'').trim().slice(0,300);
  if(!claudeAvailable())throw Error('No AI is available. Install Claude Code and sign in, or switch it on in Settings.');
  const instrument=await find(symbol),name=instrument?.name??symbol,simulated=!instrument;
  const daily=await candles(instrument,'1day',400),quote=await latest(instrument);
  if(!daily.length)throw Error('No candles for '+symbol+'.');
  // Intraday and news make the answer better but are not required. Real headlines are never mixed with made-up prices.
  const [intraday,headlines]=await Promise.all([
   candles(instrument,'5minute',7).catch(()=>[]),
   simulated?[]:news(name).catch(()=>[])
  ]);
  const facts=marketFacts({symbol,name,quote,daily,intraday,headlines:headlines.map(n=>n.title),simulated});
  const asked=topicsFor(question,2);
  const notes=await pages(asked.length?asked:['support-and-resistance','trend']).catch(()=>[]);
  const read=await withTerse(body.terse,()=>claudeAnalyze(facts,question,notes));
  return json({...read,notes:notes.map(n=>n.slug),symbol,question,price:facts.price,at:Date.now(),by:aiName(),simulated,headlines:headlines.slice(0,5)});
 }catch(e){return json({error:e.message||'Could not analyse this stock.'},400);}
}
