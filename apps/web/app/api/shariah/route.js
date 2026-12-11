import {claudeShariah,claudeAvailable} from '@tradethesis/core/claude.mjs';
import {aiName} from '@tradethesis/core/ai.mjs';
import {instruments,growwEnabled} from '@tradethesis/core/groww.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const maxDuration=180;
export const dynamic='force-dynamic';
// POST {symbol}: the AI screen of any NSE stock, listed or not.
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const symbol=String((await input(req,512)).symbol??'').trim().toUpperCase();
  if(!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol))throw Error('Enter an NSE symbol, for example TCS.');
  if(!claudeAvailable())throw Error('The AI screen needs Claude Code or ChatGPT. Switch one on in Settings.');
  let name=symbol;
  if(growwEnabled()){
   const found=(await instruments()).find(i=>i.exchange==='NSE'&&i.trading_symbol===symbol);
   if(!found)throw Error('No NSE stock is called '+symbol+'.');
   name=found.name||symbol;
  }
  return json({symbol,name,...await claudeShariah(symbol,name),by:aiName(),at:Date.now()});
 }catch(e){return json({error:e.message||'Could not screen that stock.'},400);}
}
