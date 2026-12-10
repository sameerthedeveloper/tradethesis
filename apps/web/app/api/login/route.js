import {authEnabled,checkLogin,createToken,cookieName,lifetime} from '@tradethesis/auth';
import {sameOrigin,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Slows password guessing: 5 wrong tries per address, then a 15 minute wait.
const tries=globalThis.__loginTries??=new Map();
export async function POST(req){
 if(!sameOrigin(req))return json({error:'Request blocked.'},403);
 if(!authEnabled())return json({error:'Login is not set up on this server.'},503);
 const who=req.headers.get('x-forwarded-for')?.split(',')[0].trim()||'local',now=Date.now();
 if(tries.size>5000)tries.clear();
 const t=tries.get(who);
 if(t&&t.until>now&&t.count>=5)return json({error:'Too many tries. Wait 15 minutes.'},429);
 let x;try{x=await input(req,2048);}catch{return json({error:'Enter your email and password.'},400);}
 if(!checkLogin(x?.email??'',x?.password??'')){
  tries.set(who,{count:t&&t.until>now?t.count+1:1,until:now+15*60000});
  await new Promise(r=>setTimeout(r,600));
  return json({error:'Email or password is wrong.'},401);
 }
 tries.delete(who);
 const secure=process.env.VERCEL||req.headers.get('x-forwarded-proto')==='https'?'; Secure':'';
 const token=createToken();
 // Scripts can ask for the token and send it as "Authorization: Bearer". The browser only gets the cookie.
 const res=json(x.token===true?{ok:true,token,expiresIn:lifetime}:{ok:true});
 res.headers.append('Set-Cookie',`${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${lifetime}${secure}`);
 return res;
}
