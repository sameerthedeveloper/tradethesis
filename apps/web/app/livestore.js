'use client';
// What the live desk has worked out, kept outside the components so switching stock, section or
// refreshing the page loses nothing. An answer that arrives after you have moved on is still saved.
import {useCallback,useSyncExternalStore} from 'react';

const KEY='algo-live';
let data=null;
const listeners=new Set();
const subscribe=f=>{listeners.add(f);return()=>listeners.delete(f);};
function all(){
 if(!data){try{data=JSON.parse(localStorage.getItem(KEY))??{};}catch{data={};}}
 return data;
}
// Per-candle results are saved for the newest 40 candles of each stock. Half-finished and failed ones are not.
function save(){
 const out=Object.fromEntries(Object.entries(data).map(([k,v])=>/^(scores|notes):/.test(k)
  ?[k,Object.fromEntries(Object.entries(v).filter(([,x])=>!x.busy&&!x.error).sort(([a],[b])=>a-b).slice(-40))]
  :[k,v]));
 try{localStorage.setItem(KEY,JSON.stringify(out));}catch{}
}
export function keep(key,next,start){
 const now=all();
 data={...now,[key]:typeof next==='function'?next(now[key]??start):next};
 save();listeners.forEach(f=>f());
}
// Like useState, but remembered under `key`. `start` must be a constant.
export function useKept(key,start){
 const value=useSyncExternalStore(subscribe,()=>all()[key]??start,()=>start);
 const set=useCallback(next=>keep(key,next,start),[key,start]);
 return [value,set];
}
// Points the live desk at a stock, from anywhere in the app.
export function watchLive(symbol){
 keep('list',l=>l.includes(symbol)?l:[symbol,...l].slice(0,10),[]);
 keep('symbol',symbol,'');
}
