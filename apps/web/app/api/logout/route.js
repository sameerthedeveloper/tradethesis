import {cookieName} from '@tradethesis/auth';
import {sameOrigin,json} from '../../../lib/http.mjs';
export const dynamic='force-dynamic';
export async function POST(req){
 if(!sameOrigin(req))return json({error:'Request blocked.'},403);
 const res=json({ok:true});
 res.headers.append('Set-Cookie',cookieName+'=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
 return res;
}
