// Counts the tokens each Claude call uses, and remembers answers so the same question is not paid for twice.
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {dataDir} from './datadir.mjs';
const dir=dataDir;
async function read(name,fallback){try{return JSON.parse(await readFile(join(dir(),name),'utf8'));}catch{return fallback;}}
async function write(name,value){
 await mkdir(dir(),{recursive:true});
 const file=join(dir(),name);await writeFile(file+'.tmp',JSON.stringify(value));await rename(file+'.tmp',file);
}
// One write at a time, so parallel calls do not overwrite each other.
let queue=Promise.resolve();
const update=(name,fallback,fn)=>{const run=queue.then(async()=>{const s=await read(name,fallback);fn(s);await write(name,s);});queue=run.catch(()=>{});return run;};

const blank=()=>({calls:0,input:0,output:0,cost:0,cached:0,savedTokens:0});
const fresh=()=>({since:new Date().toISOString(),kinds:{}});
export function record(kind,{input=0,output=0,cost=0}){
 return update('usage.json',fresh(),s=>{const k=s.kinds[kind]??=blank();k.calls++;k.input+=input;k.output+=output;k.cost+=cost;}).catch(()=>{});
}
export function recordSaved(kind,tokens){
 return update('usage.json',fresh(),s=>{const k=s.kinds[kind]??=blank();k.cached++;k.savedTokens+=Math.round(tokens);}).catch(()=>{});
}
export async function usage(){
 const s=await read('usage.json',fresh()),total=blank();
 for(const k of Object.values(s.kinds))for(const key of Object.keys(total))total[key]+=k[key]??0;
 return {...s,total};
}
export const resetUsage=()=>update('usage.json',fresh(),s=>{Object.assign(s,fresh());});

export const cacheKey=(...parts)=>createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,24);
export async function cacheGet(key){const e=(await read('cache.json',{}))[key];return e&&e.until>Date.now()?e:null;}
export function cacheSet(entries,ttl){
 return update('cache.json',{},all=>{
  const now=Date.now();
  for(const [key,value] of entries)all[key]={...value,until:now+ttl};
  for(const key of Object.keys(all))if(all[key].until<=now)delete all[key];
  // Oldest go first if it ever grows large.
  const keys=Object.keys(all);for(const key of keys.slice(0,Math.max(0,keys.length-600)))delete all[key];
 }).catch(()=>{});
}
