import {brain,search} from '@tradethesis/core/brain.mjs';
import {allowed,json} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const card=({slug,title,summary,type})=>({slug,title,summary,type});
// ?page= one note, ?q= search, nothing = the shelves. Notes are only ever looked up by name, never by path.
export async function GET(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const data=await brain();
  if(!data)return json({missing:true});
  const url=new URL(req.url),slug=url.searchParams.get('page'),query=url.searchParams.get('q')?.slice(0,200);
  if(slug){
   const p=data.pages.get(slug);
   if(!p)return json({error:'That note has not been written yet.'},404);
   return json({...card(p),body:p.body,updated:p.updated,exists:p.links.filter(l=>data.pages.has(l)),linkedFrom:[...data.pages.values()].filter(o=>o.slug!==slug&&o.links.includes(slug)).map(card)});
  }
  if(query)return json({results:search(data,query).map(r=>card(r.page))});
  return json({total:data.pages.size,shelves:data.groups.map(g=>({name:g.name,pages:g.slugs.map(s=>card(data.pages.get(s)))}))});
 }catch{return json({error:'Could not read your notes.'},500);}
}
