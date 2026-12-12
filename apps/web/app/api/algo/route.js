import {allowed,json,input} from '../../../lib/http.mjs';
import {status,act} from '../../../lib/algo-runner.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{return json(await status());}catch(e){return json({error:e.message},400);}
}
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{await act(await input(req));return json(await status());}catch(e){return json({error:e.message},400);}
}
