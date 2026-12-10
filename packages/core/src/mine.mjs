// "My library": strategies you built, kept in this browser.
import {cleanSpec} from './pine.mjs';
const KEY='algo-mine';
export function getMine(storage=globalThis.localStorage){
 try{return JSON.parse(storage.getItem(KEY)||'[]').flatMap(s=>{try{return [cleanSpec(s)];}catch{return [];}});}catch{return [];}
}
// Newest first. A strategy with the same name and different rules gets a number, so nothing is overwritten.
export function saveMine(raw,storage=globalThis.localStorage){
 const spec=cleanSpec(raw),list=getMine(storage),rules=s=>JSON.stringify({...s,name:''});
 const same=list.find(s=>rules(s)===rules(spec)&&s.name.replace(/ \(\d+\)$/,'')===spec.name);
 if(same)return same.name;
 let name=spec.name;for(let n=2;list.some(s=>s.name===name);n++)name=spec.name.slice(0,54)+' ('+n+')';
 storage.setItem(KEY,JSON.stringify([{...spec,name},...list].slice(0,40)));
 return name;
}
export function removeMine(name,storage=globalThis.localStorage){
 const list=getMine(storage).filter(s=>s.name!==name);storage.setItem(KEY,JSON.stringify(list));return list;
}
