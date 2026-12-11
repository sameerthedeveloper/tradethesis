import {marketOpen} from '@tradethesis/core/live.mjs';
import {allowed,json} from '../../../lib/http.mjs';
import {cleanSymbol,find,latest} from '../../../lib/market.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// ?symbol=X is the price right now.
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const symbol=cleanSymbol(new URL(req.url).searchParams.get('symbol'));
  const instrument=await find(symbol),q=await latest(instrument);
  if(!Number.isFinite(q.price))throw Error('No live price for '+symbol+'.');
  return json({symbol,name:instrument?.name??symbol,open:marketOpen(),quote:q});
 }catch(e){return json({error:e.message||'Could not load the price.'},400);}
}
