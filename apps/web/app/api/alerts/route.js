import {checkAlerts} from '@tradethesis/core/extra.mjs';
import {growwEnabled,match,quote} from '@tradethesis/core/groww.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 if(!growwEnabled())return json({rang:[]});
 try{return json({rang:await checkAlerts(async s=>{const q=await quote(await match(s,'NSE'));if(!Number.isFinite(q.price))throw Error('No price');return q.price;})});}
 catch(e){return json({error:e.message},400);}
}
