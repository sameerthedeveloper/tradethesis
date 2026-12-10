'use client';
// A working replica of the menu bar app, so visitors can feel it before installing.
import {useState} from 'react';
const ais=['Claude Code','ChatGPT','Off'];
export default function MenuMock(){
 const [open,setOpen]=useState(true),[on,setOn]=useState(true),[ai,setAi]=useState('Claude Code');
 return <figure className="mac" aria-label="Preview of the TradeThesis menu bar app">
  <div className="mac-bar">
   <span/><span className="mac-time">Thu 09:15</span>
   <button type="button" className={'mac-icon '+(on?'':'off')} aria-expanded={open} aria-label="TradeThesis menu" onClick={()=>setOpen(!open)}>
    <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3v14h16M5 13l4-4 3 2 5-6M13 5h4v4"/></svg>
   </button>
  </div>
  {open&&<div className="mac-menu">
   <p className="mac-state"><i className={on?'on':''}/>TradeThesis · {on?'Running':'Stopped'}</p>
   <p className="mac-sub">{on?'Only on this computer':'Press start'}</p>
   <hr/>
   <a className={on?'':'disabled'} href="#try">Open TradeThesis<kbd>⌘O</kbd></a>
   <button type="button" onClick={()=>setOn(!on)}>{on?'Stop server':'Start server'}</button>
   <hr/>
   <p className="mac-sub">Answered by</p>
   {ais.map(a=><button type="button" key={a} aria-pressed={ai===a} onClick={()=>setAi(a)}><span>{ai===a?'✓':''}</span>{a}</button>)}
   <hr/>
   <p className="mac-item">Start at login<kbd>✓</kbd></p>
  </div>}
  <figcaption>Try it. This is the whole control panel.</figcaption>
 </figure>;
}
