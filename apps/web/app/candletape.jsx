'use client';
// Every candle, read as it forms. The shape is worked out here at once; Claude adds a line when asked, or at each close.
import {useEffect,useMemo,useRef,useState} from 'react';
import Icon from './icons';
import {useKept} from './livestore';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
import {readCandle,closesIn} from '@tradethesis/core/live.mjs';
import {SKILLS} from '@tradethesis/core/candlelist.mjs';

const num=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const hhmm=t=>new Date(t*1000).toISOString().slice(11,16);

// The candle itself, drawn to its own proportions.
function Glyph({bar}){
 const size=bar.high-bar.low||1,y=v=>2+(bar.high-v)/size*36;
 return <svg className={bar.close>=bar.open?'g up':'g down'} viewBox="0 0 16 40" aria-hidden="true"><line x1="8" x2="8" y1={y(bar.high)} y2={y(bar.low)}/><rect x="3" width="10" y={y(Math.max(bar.open,bar.close))} height={Math.max(1.5,Math.abs(y(bar.open)-y(bar.close)))}/></svg>;
}

function Countdown({bar,simulated}){
 const [left,setLeft]=useState(null);
 useEffect(()=>{const tick=()=>setLeft(Math.ceil(closesIn(bar,{simulated})/1000));tick();const t=setInterval(tick,1000);return()=>clearInterval(t);},[bar,simulated]);
 if(!left)return null;
 return <span className="countdown">closes in {Math.floor(left/60)}:{String(left%60).padStart(2,'0')}</span>;
}

const NONE={};
const mark={positive:'+',negative:'−',neutral:'='};
// Eleven cells, one per skill, always in the same order so candles can be compared at a glance.
function Strip({result,open,onToggle}){
 if(!result||result.busy)return <div className="strip waiting" aria-label="Running 11 skills">{SKILLS.map(([id],i)=><i key={id} style={{'--i':i}}/>)}</div>;
 if(result.error)return <p className="strip-error">{result.error}</p>;
 const {up,down,label}=result.score;
 return <button type="button" className="strip" aria-expanded={open} onClick={onToggle} aria-label={`${label}: ${up} for, ${down} against. Show all 11 skills`}>
  {result.skills.map((s,i)=><i key={s.id} className={s.sentiment} style={{'--i':i}} title={`${s.label}: ${s.title}`}><Icon name={s.id} size={12}/></i>)}
  <span><b>{label}</b>{up}▲ {down}▼</span>
 </button>;
}
function Detail({skills}){
 return <ul className="skillgrid">{skills.map(s=><li key={s.id} className={s.sentiment}><p><Icon name={s.id} size={13}/>{s.label}<i aria-label={s.sentiment}>{mark[s.sentiment]}</i></p><b>{s.title}</b><span>{s.why}</span></li>)}</ul>;
}

export default function CandleTape({symbol,bars,simulated,ai}){
 const [auto,setAuto]=useKept('auto',false),[notes,setNotes]=useKept('notes:'+symbol,NONE),[scores,setScores]=useKept('scores:'+symbol,NONE),[open,setOpen]=useKept('open:'+symbol,0),[shown,setShown]=useKept('shown:'+symbol,8);
 const forming=closesIn(bars.at(-1),{simulated})>0;
 const closed=forming?bars.length-1:bars.length;
 const lastClosed=bars[closed-1]?.time;
 const latest=useRef(bars);latest.current=bars;
 async function send(time,claude){
  const all=latest.current,i=all.findIndex(b=>b.time===time);if(i<1)throw Error('Not enough candles before this one.');
  const r=await fetch('/api/candle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol,claude,terse:getPrefs().terse,capital:getPrefs().capital,bars:all.slice(Math.max(0,i-79),i+1)})});
  const d=await r.json();if(!r.ok)throw Error(d.error);return d;
 }
 async function score(time){
  setScores(s=>({...s,[time]:{busy:true}}));
  let result;
  try{result=await send(time,false);}catch(e){result={error:e.message||'Could not run the skills.'};}
  setScores(s=>({...s,[time]:result}));
 }
 async function ask(time){
  setNotes(n=>({...n,[time]:{busy:true}}));
  let result;
  try{
   const d=await send(time,true);
   setScores(s=>({...s,[time]:d}));
   result=d.noteError?{error:d.noteError}:{sentiment:d.sentiment,note:d.note};
  }catch(e){result={error:e.message||'Could not read this candle.'};}
  setNotes(n=>({...n,[time]:result}));
 }
 // The skills cost no tokens, so every closed candle on screen gets them, newest first, one at a time.
 const scoring=Object.values(scores).some(s=>s.busy);
 const unscored=bars.slice(Math.max(1,bars.length-shown),closed).reverse().find(b=>!scores[b.time])?.time;
 useEffect(()=>{
  if(unscored&&!scoring&&!document.hidden)score(unscored);
 },[unscored,scoring]);// eslint-disable-line react-hooks/exhaustive-deps
 // One request at a time: if Claude is still writing, the newest closed candle goes next.
 const waiting=Object.values(notes).some(n=>n.busy);
 useEffect(()=>{
  if(auto&&ai&&!waiting&&lastClosed&&!notes[lastClosed]&&!document.hidden)ask(lastClosed);
 },[auto,ai,waiting,lastClosed]);// eslint-disable-line react-hooks/exhaustive-deps
 // A failed request switches the feed off, so a broken AI is not called at every close.
 useEffect(()=>{if(auto&&notes[lastClosed]?.error)setAuto(false);},[notes,lastClosed,auto]);
 const rows=useMemo(()=>bars.map((bar,i)=>({bar,i})).reverse().slice(0,shown).map(({bar,i})=>({bar,i,...readCandle(bars,i)})),[bars,shown]);
 return <section className="candles" aria-label="Candle by candle">
  <header>
   <h4>Candle by candle · 11 skills</h4>
   <label className="switch"><input type="checkbox" checked={auto&&ai} disabled={!ai} onChange={e=>setAuto(e.target.checked)}/><span/>Claude on every candle</label>
  </header>
  {auto&&ai&&<p className="demo-note">Claude writes a note each time a candle closes while this page is open. Each note uses tokens.</p>}
  <ol>{rows.map((r,k)=>{
   const now=k===0&&forming,note=notes[r.bar.time];
   return <li key={r.bar.time} className={r.sentiment+(now?' forming':'')}>
    <time>{hhmm(r.bar.time)}</time>
    <Glyph bar={r.bar}/>
    <div>
     <p className="what"><b>{r.shape}</b>{now&&<Countdown bar={r.bar} simulated={simulated}/>}{r.tags.map(t=><em key={t}>{t}</em>)}</p>
     <p className="meaning">{now?'Still forming. So far: ':''}{r.meaning}</p>
     {!now&&r.i>0&&<Strip result={scores[r.bar.time]} open={open===r.bar.time} onToggle={()=>setOpen(o=>o===r.bar.time?0:r.bar.time)}/>}
     {open===r.bar.time&&scores[r.bar.time]?.skills&&<Detail skills={scores[r.bar.time].skills}/>}
     {note&&<p className={'ai '+(note.sentiment??'')} role="status">{note.busy?<span className="dots">Claude is reading</span>:note.error?<>{note.error}</>:<><Icon name="sparkle" size={13}/>{note.note}</>}</p>}
    </div>
    <div className="end"><b>₹{num(r.bar.close)}</b><span className={r.changePct<0?'down':'up'}>{r.changePct>=0?'+':'−'}{Math.abs(r.changePct).toFixed(2)}%</span>{!now&&ai&&(!note||note.error)&&<button type="button" disabled={waiting} onClick={()=>ask(r.bar.time)}>Ask Claude</button>}</div>
   </li>;
  })}</ol>
  {bars.length>shown&&<button type="button" className="earlier" onClick={()=>setShown(s=>s+20)}>Show earlier candles</button>}
 </section>;
}
