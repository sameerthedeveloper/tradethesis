import {start,session,finish,forget,queryQuote} from '@tradethesis/core/mcp.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const name='algo_groww_session';
const sid=req=>req.cookies.get(name)?.value;
function redirect(req,tag){const u=new URL('http://'+req.headers.get('host')+'/app');u.searchParams.set('groww',tag);return Response.redirect(u,303);}
export async function GET(req){
 const p=req.nextUrl.searchParams;
 if(!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.headers.get('host')||''))return json({error:'Sign in required.'},403);
 if(p.has('state')||p.has('code')||p.has('error')){
  const s=session(sid(req));if(p.has('error')||!s)return redirect(req,'cancelled');
  try{await finish(s,p.get('state'),p.get('code'));return redirect(req,'connected');}catch{forget(sid(req));return redirect(req,'failed');}
 }
 if(!allowed(req))return json({error:'Sign in required.'},403);
 return json({connected:!!session(sid(req))?.ready});
}
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const x=await input(req);
  if(x.action==='connect'){
   const value=await start('http://'+req.headers.get('host')+'/api/mcp');
   const r=json({url:value.url,connected:value.ready});r.headers.append('Set-Cookie',name+'='+value.id+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=5400');return r;
  }
  if(x.action==='disconnect'){forget(sid(req));const r=json({connected:false});r.headers.append('Set-Cookie',name+'=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');return r;}
  if(x.action==='quote')return json(await queryQuote(session(sid(req)),x.symbol,x.exchange));
  return json({error:'Unsupported operation.'},400);
 }catch(e){return json({error:e.message||'Groww MCP request failed.'},400);}
}
