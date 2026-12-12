import {readAll,write} from '@tradethesis/core/db.mjs';
import {synced} from '@tradethesis/core/sync.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// GET everything saved. POST {changes:{key:value|null}} saves some of it.
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{return json({data:readAll()});}catch(e){return json({error:e.message},500);}
}
export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const body=await input(req,12e6);
  const changes=Object.entries(body?.changes??{});
  if(changes.some(([k,v])=>!synced(k)||(v!==null&&typeof v!=='string')))return json({error:'Not something this app saves.'},400);
  write(Object.fromEntries(changes));
  return json({saved:changes.length});
 }catch(e){return json({error:e.message||'Could not save.'},400);}
}
