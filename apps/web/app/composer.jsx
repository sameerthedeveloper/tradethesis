'use client';
import {useEffect,useLayoutEffect,useState} from 'react';
import Icon from './icons';
import {interpret,stockWord} from '@tradethesis/core/smart.mjs';
import {needsParams} from '@tradethesis/core/params.mjs';
const commands=[
 ['plan','Next working day: levels, entries, stops and news','/plan TCS 10000'],
 ['nextday','After market: tomorrow’s entry, levels, stops','/nextday TCS 10000'],
 ['report','PDF: backtest + fundamentals and price analysis','/report TCS'],
 ['trade','Full ticket: entry, stop, target, size, odds','/trade SUNPHARMA 10000'],
 ['scan','Daily chart rules for several stocks','/scan SUNPHARMA, HCLTECH, TCS'],
 ['entry','Did the breakout trigger?','/entry SUNPHARMA'],
 ['exit','Stop and target','/exit SUNPHARMA'],
 ['size','How many shares','/size SUNPHARMA 10000'],
 ['risk','Pass or block','/risk SUNPHARMA 10000'],
 ['odds','Target or stop first?','/odds SUNPHARMA 10000'],
 ['news','Headlines from the last 7 days','/news TCS'],
 ['analyst','Latest quarterly results','/analyst TCS'],
 ['insiders','Promoter trades and big deals','/insiders TCS'],
 ['alerts','Price alerts','/alerts SUNPHARMA above 250'],
 ['broker','Paper orders','/broker SUNPHARMA 10000'],
 ['help','List all skills','/help']
];
// Plain words become commands, stock names are suggested.
// Enter sends, Shift+Enter adds a line, "/" opens commands, ↑ recalls the last message, Esc stops.
export default function Composer({inputRef,value,onChange,onSend,onStop,busy,lastSent,lastSymbol,editing,onCancelEdit,children}){
 const [active,setActive]=useState(0),[dismissed,setDismissed]=useState(false);
 const typed=value.match(/^\/(\w*)$/)?.[1];
 const matches=typed===undefined||dismissed?[]:commands.filter(c=>c[0].startsWith(typed.toLowerCase()));
 useEffect(()=>{setActive(0);if(!value.startsWith('/'))setDismissed(false);},[value]);
 // What Enter will actually run, if the words were understood.
 const understood=interpret(value,lastSymbol),needs=understood&&needsParams(understood);
 // Stock suggestions for the word being typed.
 const word=matches.length?'':stockWord(value);
 const [stocks,setStocks]=useState({word:'',list:[]}),[chosen,setChosen]=useState(-1),[hidden,setHidden]=useState('');
 useEffect(()=>{
  setChosen(-1);if(!word)return;
  let current=true;const t=setTimeout(()=>fetch('/api/candles?search='+encodeURIComponent(word)).then(r=>r.json()).then(d=>current&&setStocks({word,list:(d.matches??[]).slice(0,5)})).catch(()=>{}),180);
  return()=>{current=false;clearTimeout(t);};
 },[word]);
 // Nothing to suggest once the symbol is already typed in full.
 const exact=stocks.list.some(s=>s.symbol===word.toUpperCase());
 const suggested=word&&stocks.word===word&&hidden!==value&&!exact?stocks.list:[];
 const useStock=s=>{const next=value.slice(0,value.length-word.length)+s.symbol;onChange(next);setHidden(next);inputRef.current?.focus();};
 useLayoutEffect(()=>{const t=inputRef.current;if(!t)return;t.style.height='auto';t.style.height=Math.min(t.scrollHeight,200)+'px';},[value,inputRef]);
 const pick=c=>{onChange(c[2]);setDismissed(true);inputRef.current?.focus();};
 const send=(asTyped)=>{if(!busy&&value.trim())onSend(!asTyped&&understood?understood:value.trim());};
 function key(e){
  if(e.nativeEvent.isComposing)return;
  if(matches.length){
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setActive(a=>(a+(e.key==='ArrowDown'?1:matches.length-1))%matches.length);return;}
   if(e.key==='Tab'||(e.key==='Enter'&&!e.shiftKey&&value!=='/'+matches[active][0])){e.preventDefault();pick(matches[active]);return;}
   if(e.key==='Escape'){setDismissed(true);return;}
  }
  if(suggested.length){
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setChosen(a=>(Math.max(a,e.key==='ArrowDown'?-1:0)+(e.key==='ArrowDown'?1:suggested.length-1))%suggested.length);return;}
   // Enter only takes a suggestion you moved to, so it never hijacks sending.
   if(e.key==='Tab'||(e.key==='Enter'&&chosen>=0)){e.preventDefault();useStock(suggested[Math.max(chosen,0)]);return;}
   if(e.key==='Escape'){setHidden(value);return;}
  }
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}
  else if(e.key==='ArrowUp'&&!value&&lastSent){e.preventDefault();onChange(lastSent);}
  else if(e.key==='Escape'){if(busy)onStop();else if(editing)onCancelEdit();}
 }
 return <div className="composer-wrap">
  {matches.length>0&&<ul className="slash-menu" role="listbox" aria-label="Commands">{matches.map((c,i)=><li key={c[0]} role="option" aria-selected={i===active}><button type="button" onMouseDown={e=>{e.preventDefault();pick(c);}} onMouseEnter={()=>setActive(i)}><Icon name={c[0]==='help'?'sparkle':c[0]} size={17}/><code>/{c[0]}</code><span>{c[1]}</span></button></li>)}</ul>}
  {suggested.length>0&&<ul className="slash-menu stocks" role="listbox" aria-label="Stocks">{suggested.map((s,i)=><li key={s.symbol} role="option" aria-selected={i===chosen}><button type="button" onMouseDown={e=>{e.preventDefault();useStock(s);}} onMouseEnter={()=>setChosen(i)}><Icon name="chart" size={16}/><code>{s.symbol}</code><span>{s.name}</span>{i===0&&<kbd>Tab</kbd>}</button></li>)}</ul>}
  {understood&&!busy&&<p className="understood" role="status"><Icon name="sparkle" size={14}/><span><kbd>Enter</kbd> {needs?'asks for details of':'runs'} <code>{understood}</code></span><button type="button" onClick={()=>send(true)}>Send as typed</button></p>}
  {editing&&<p className="editing">Editing an earlier message. Sending replaces everything after it.<button type="button" onClick={onCancelEdit}>Cancel</button></p>}
  <form className="composer" onSubmit={e=>{e.preventDefault();send();}} onClick={e=>{if(e.target===e.currentTarget)inputRef.current?.focus();}}>
   <textarea ref={inputRef} rows={1} value={value} maxLength={4000} autoFocus aria-label="Message" placeholder={lastSymbol?`Try “news on it” or “trade ${lastSymbol} with 10k”`:'Try “news on reliance” or “trade tcs with 10k”  (/ for commands)'} onChange={e=>onChange(e.target.value)} onKeyDown={key}/>
   <div className="composer-actions">{children}{busy?<button type="button" className="send stop" onClick={onStop} aria-label="Stop"><Icon name="stop" size={15}/></button>:<button type="submit" className="send" disabled={!value.trim()} aria-label="Send"><Icon name="send" size={18}/></button>}</div>
  </form>
 </div>;
}
