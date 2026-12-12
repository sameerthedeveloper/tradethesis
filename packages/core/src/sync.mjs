// Decides what moves between this browser and the database. No server imports: the browser runs this.
// A "mark" remembers what a key held when the two last agreed, which shows who has changed since.

// How the browser looks or where you were is left to each browser.
const local=new Set(['algo-theme','algo-rail','algo-active','algo-live']);
export const synced=key=>/^algo-[\w:&.-]{1,80}$/.test(key)&&!local.has(key);

export function mark(value){
 if(value==null)return '-';
 let h=2166136261;
 for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);
 return value.length+'.'+(h>>>0).toString(36);
}
// Lists made on two browsers before they ever synced are joined, not overwritten.
const ids={'algo-chats':x=>x?.id,'algo-mine':x=>x?.name,'algo-prompts':x=>x};
function join(key,mine,theirs){
 if(!ids[key])return theirs;
 try{
  const all=[...JSON.parse(theirs),...JSON.parse(mine)],seen=new Set();
  return JSON.stringify(all.filter(x=>!seen.has(ids[key](x))&&seen.add(ids[key](x))));
 }catch{return theirs;}
}
// On opening the app: what to change in this browser. `remote` holds null for deleted keys.
export function pull(mine,remote,marks){
 const set={},remove=[],next={...marks};
 for(const [key,theirs] of Object.entries(remote)){
  if(!synced(key))continue;
  const here=mine[key]??null,known=marks[key];
  // Changed in this browser since the last sync: this copy wins and is sent up.
  if(known!==undefined&&mark(here)!==known)continue;
  if(known===undefined&&here!==null&&here!==theirs){
   if(theirs!==null){const both=join(key,here,theirs);if(both!==here)set[key]=both;next[key]=mark(theirs);}
   continue;
  }
  if(theirs===null){if(here!==null)remove.push(key);}
  else if(theirs!==here)set[key]=theirs;
  next[key]=mark(theirs);
 }
 // A key the database has never heard of (new file, or reset) is sent up again, never deleted.
 for(const key of Object.keys(next))if(!(key in remote))delete next[key];
 return {set,remove,marks:next};
}
// While the app is open: what has changed here and needs saving.
export function changes(mine,marks){
 const out={};
 for(const key of new Set([...Object.keys(mine),...Object.keys(marks)]))
  if(synced(key)&&mark(mine[key])!==(marks[key]??'-'))out[key]=mine[key]??null;
 return out;
}
