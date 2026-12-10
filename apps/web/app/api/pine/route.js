import {claudeStrategy,claudeAvailable,withTerse} from '@tradethesis/core/claude.mjs';
import {cleanSpec} from '@tradethesis/core/pine.mjs';
import {allowed,json,input} from '../../../lib/http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function POST(req){
 if(!allowed(req))return json({error:'Sign in required.'},403);
 try{
  const x=await input(req,24000);
  if(typeof x.text!=='string'||!x.text.trim()||x.text.length>8000)throw Error('Describe a strategy or paste Pine Script (up to 8,000 characters).');
  if(!claudeAvailable())throw Error('No AI was found. You can still build the rules by hand below.');
  let current=null;try{current=x.current?cleanSpec(x.current):null;}catch{}
  return json(await withTerse(x.terse!==false,()=>claudeStrategy(x.text,current)));
 }catch(e){return json({error:e.message||'Could not build that strategy.'},400);}
}
