import {loadChain} from '../../../lib/niftychain.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';

// GET ?expiry=YYYY-MM-DD: the Nifty option chain, 15 strikes each side of the money.
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{return json(await loadChain(new URL(req.url).searchParams.get('expiry')));}
 catch(e){return json({error:e.message||'Could not load the option chain.'},400);}
}
