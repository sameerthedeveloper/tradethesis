import {load} from '@tradethesis/core/extra.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Read-only view of the practice account for the dashboard.
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{const {positions,alerts}=await load();return json({positions,alerts});}
 catch(e){return json({error:e.message},400);}
}
