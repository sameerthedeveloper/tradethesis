import {claudeCandle,claudeAvailable,withTerse} from '@tradethesis/core/claude.mjs';
import {cleanBars,candleFacts} from '@tradethesis/core/live.mjs';
import {candleSkills,tally} from '@tradethesis/core/candleskills.mjs';
import {load} from '@tradethesis/core/extra.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
import {cleanSymbol,find,candles} from '../../../lib/market.mjs';
import {outside} from '../../../lib/outside.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=90;
// POST {symbol, bars, capital?, claude?, terse?}: all eleven skills on the last candle in `bars`,
// plus Claude's note when `claude` is true. The browser sends the candles because it holds the live ones.
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const body=await input(req,16384),symbol=cleanSymbol(body.symbol),bars=cleanBars(body.bars);
  const capital=Number(body.capital)>=100&&Number(body.capital)<=1e9?Number(body.capital):10000;
  const wantsAi=body.claude===true;
  if(wantsAi&&!claudeAvailable())throw Error('No AI is available. Install Claude Code and sign in, or switch it on in Settings.');
  const instrument=await find(symbol),simulated=!instrument;
  return await withTerse(body.terse,async()=>{
   const [past,daily,saved,beyond]=await Promise.all([
    candles(instrument,'5minute',60).catch(()=>[]),
    candles(instrument,'1day',90).catch(()=>[]),
    load().catch(()=>({alerts:[]})),
    outside({symbol,name:instrument?.name??symbol,simulated,ai:wantsAi})
   ]);
   const skills=candleSkills({symbol,session:bars,past,daily,capital,outside:beyond,alerts:saved.alerts});
   const out={skills,score:tally(skills)};
   // The skills still show if Claude does not answer.
   if(wantsAi)try{Object.assign(out,await claudeCandle(candleFacts(symbol,bars,simulated,skills)));}catch(e){out.noteError=e.message;}
   return json(out);
  });
 }catch(e){return json({error:e.message||'Could not read this candle.'},400);}
}
