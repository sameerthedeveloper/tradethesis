import {usage,resetUsage} from '@tradethesis/core/usage.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req){return allowed(req)?json(await usage()):json({error:'Sign in required.'},403);}
export async function DELETE(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 await resetUsage();return json(await usage());
}
