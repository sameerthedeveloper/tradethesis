'use client';
// Loads your saved data from the database before the app starts, then saves changes as you work.
// The app itself keeps using localStorage, so it still works if the database cannot be reached.
import {useEffect,useState} from 'react';
import {pull,changes,mark,synced} from '@tradethesis/core/sync.mjs';

const MARKS='tt-sync';
const snapshot=()=>Object.fromEntries(Object.keys(localStorage).filter(synced).map(k=>[k,localStorage.getItem(k)]));
const readMarks=()=>{try{return JSON.parse(localStorage.getItem(MARKS))??{};}catch{return {};}};
const writeMarks=m=>localStorage.setItem(MARKS,JSON.stringify(m));

let saving=false;
async function save(){
 if(saving)return;
 const out=changes(snapshot(),readMarks());
 if(!Object.keys(out).length)return;
 saving=true;
 try{
  const body=JSON.stringify({changes:out});
  // keepalive lets a small save finish while the tab closes; browsers refuse it for big ones.
  const r=await fetch('/api/db',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:body.length<60000});
  if(r.ok)writeMarks({...readMarks(),...Object.fromEntries(Object.entries(out).map(([k,v])=>[k,mark(v)]))});
 }catch{}
 finally{saving=false;}
}
async function load(){
 const r=await fetch('/api/db',{signal:AbortSignal.timeout(4000)});
 if(!r.ok)return false;
 const {data}=await r.json(),{set,remove,marks}=pull(snapshot(),data,readMarks());
 for(const [k,v] of Object.entries(set))localStorage.setItem(k,v);
 for(const k of remove)localStorage.removeItem(k);
 writeMarks(marks);
 return true;
}

export default function Synced({children}){
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  let timer,gone=false;
  const hidden=()=>document.visibilityState==='hidden'&&save();
  load().catch(()=>false).then(ok=>{
   if(gone)return;
   setReady(true);
   if(!ok)return;
   timer=setInterval(save,2000);
   document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',save);
  });
  return()=>{gone=true;clearInterval(timer);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',save);};
 },[]);
 return ready?children:null;
}
