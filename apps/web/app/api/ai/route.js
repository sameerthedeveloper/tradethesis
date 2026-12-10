import {choose,aiStatus,provider} from '@tradethesis/core/ai.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{choose((await input(req,256)).provider);return json({claude:!!provider(),ai:aiStatus()});}
 catch(e){return json({error:e.message},400);}
}
