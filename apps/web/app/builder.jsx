'use client';
import {useEffect,useState} from 'react';
import {operands,operators,starter,templates,toPine,cleanSpec,sentence} from '@tradethesis/core/pine.mjs';
import {PriceChart,EquityChart} from './charts';
import {Copy} from './markdown';
import Icon from './icons';
import Notes from './notes';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
import ModeSwitch from './mode-switch';
import {saveMine} from '@tradethesis/core/mine.mjs';
import './builder.css';
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:0});
const signed=n=>(n>=0?'+':'')+n.toFixed(1)+'%';
const asks=['Add a 5% stop loss','Only buy in an uptrend','Trade less often','Add a volume filter'];
const tabs=[['chart','Chart'],['coach','Coach'],['equity','Equity'],['trades','Trades'],['pine','Pine Script']];

function Operand({value,onChange,label}){
 return <span className="operand"><select aria-label={label} value={value.type} onChange={e=>{const type=e.target.value;onChange(operands[type].n===undefined?{type}:{type,n:operands[type].n});}}>{Object.entries(operands).map(([k,o])=><option key={k} value={k}>{o.label}</option>)}</select>{value.n!==undefined&&<input type="number" aria-label={label+(value.type==='number'?' value':' length')} value={value.n} onChange={e=>onChange({...value,n:e.target.value===''?'':Number(e.target.value)})}/>}</span>;
}
function Rules({kind,step,title,joiner,list,onChange,min}){
 const set=(i,patch)=>onChange(list.map((r,k)=>k===i?{...r,...patch}:r));
 return <section className={'rules '+kind}>
  <h3><span><b className="sb-step">{step}</b>{title}</span>{list.length>1&&<em>{joiner==='and'?'all must be true':'any one is enough'}</em>}</h3>
  {!list.length&&<p className="hint">No rule. Only the stop or target will close a trade.</p>}
  {list.map((r,i)=><div key={i}>{i>0&&<span className="joiner">{joiner}</span>}<div className="rule-card">
   <Operand label={title+' first value'} value={r.left} onChange={left=>set(i,{left})}/>
   <select className="op" aria-label="Comparison" value={r.op} onChange={e=>set(i,{op:e.target.value})}>{Object.entries(operators).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <Operand label={title+' second value'} value={r.right} onChange={right=>set(i,{right})}/>
   {list.length>min&&<button type="button" className="remove" aria-label="Remove condition" onClick={()=>onChange(list.filter((_,k)=>k!==i))}><Icon name="close" size={13}/></button>}
  </div></div>)}
  {list.length<6&&<button type="button" className="add" onClick={()=>onChange([...list,{left:{type:'close'},op:'above',right:{type:'sma',n:50}}])}><Icon name="plus" size={12}/>Add condition</button>}
 </section>;
}
function Risk({label,value,max,step,onChange}){
 return <label className="risk-knob"><span>{label}<output>{value?value+'%':'off'}</output></span><input type="range" min={0} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/></label>;
}
// The answer in one line, before any numbers.
function Verdict({r}){
 const gap=r.returnPct-r.holdPct;
 const [tone,title]=!r.trades?['flat','Never traded']:r.trades<10?['flat','Too few trades to judge']:r.returnPct<0?['bad','Lost money']:gap<0?['flat','Made money, but holding did better']:['good','Beat just holding'];
 return <div className={'sb-verdict '+tone}><b>{title}</b>{r.trades>0&&<span>{Math.abs(gap).toFixed(1)} points {gap<0?'behind':'ahead of'} buy and hold, over {r.trades} trade{r.trades===1?'':'s'}</span>}</div>;
}
// Plain observations about this result, most important first.
function advice(r,spec){
 const out=[],c=r.coach,rarest=[...c.rules].sort((a,b)=>a.days-b.days)[0];
 if(!c.together)out.push(['bad',`Your buy rules were never true at the same time. “${rarest.text}” is the strictest. Loosen or remove it.`]);
 else if(r.trades<10)out.push(['warn',`Only ${r.trades} trades, too few to trust. “${rarest.text}” is the tightest rule.`]);
 if(r.trades&&r.returnPct<r.holdPct)out.push(['warn',`Simply holding did ${(r.holdPct-r.returnPct).toFixed(1)} points better.`]);
 else if(r.trades>=10)out.push(['good',`It beat holding by ${(r.returnPct-r.holdPct).toFixed(1)} points.`]);
 if(!spec.stopPct&&r.maxDrawdownPct>15)out.push(['warn',`No stop loss, and the worst fall was ${r.maxDrawdownPct.toFixed(0)}%.`]);
 if(!spec.exit.length&&!spec.stopPct&&!spec.targetPct)out.push(['bad','Nothing ever sells. Add a sell rule, stop or target.']);
 if(r.winRate!==null&&r.winRate<35&&r.trades>=10)out.push(['warn',`Only ${r.winRate.toFixed(0)}% of trades won. Expect long losing streaks.`]);
 return out;
}
function Coach({result,found,searching,onSearch,onApply}){
 const c=result.coach,share=d=>c.days?100*d/c.days:0;
 const spec=result.spec;
 return <div className="coach">
  <ul className="advice">{advice(result,spec).map(([tone,text])=><li key={text} className={tone}><Icon name={tone==='good'?'pass':tone==='bad'?'fail':'sparkle'} size={15}/>{text}</li>)}</ul>
  <h4>How often each buy rule is true</h4>
  {c.rules.map(r=><div className="meter" key={r.text}><span>{r.text}</span><b>{r.days} {result.intraday?'candles':'days'}</b><div><i style={{width:share(r.days)+'%'}}/></div></div>)}
  {c.rules.length>1&&<div className="meter all"><span>All together</span><b>{c.together} {result.intraday?'candles':'days'}</b><div><i style={{width:share(c.together)+'%'}}/></div></div>}
  <h4>Better settings</h4>
  {!found?<><p className="sk-explain">Tries one change at a time on the first 70% of the period, then checks each on the last 30% it never saw.</p><button className="improve" onClick={onSearch} disabled={searching}><Icon name="sparkle" size={15}/>{searching?'Testing variations…':'Find better settings'}</button></>
  :found.error?<p className="notice">{found.error}</p>
  :!found.ideas.length?<p className="sk-explain">Tried {found.tried} variations. None was clearly better.</p>
  :<><p className="sk-fine">Tried {found.tried} variations. Unseen data starts {found.split}. Your current version returned {signed(found.base.past.returnPct)} before it and {signed(found.base.unseen.returnPct)} after.</p>
   {found.ideas.map(i=><div className={'idea '+(i.holds?'holds':'')} key={i.label}><div><b>{i.label}</b><span>Past {signed(i.past.returnPct)} · Unseen <em className={i.unseen.returnPct<0?'loss':'profit'}>{signed(i.unseen.returnPct)}</em> · {i.unseen.trades} trade{i.unseen.trades===1?'':'s'}</span><small>{i.holds?'Also better on unseen data':'Did not hold up on unseen data, probably luck'}</small></div><button onClick={()=>onApply(i.spec)}>Apply</button></div>)}</>}
 </div>;
}
export default function Builder({initial}){
 const [spec,setSpec]=useState(initial?.spec??starter),[text,setText]=useState(''),[notes,setNotes]=useState(initial?.notes??''),[building,setBuilding]=useState(false),[buildError,setBuildError]=useState('');
 const [prefs]=useState(getPrefs);
 const [symbol,setSymbol]=useState(prefs.symbol),[typed,setTyped]=useState(prefs.symbol),[capital,setCapital]=useState(prefs.capital),[years,setYears]=useState(3);
 const [mode,setMode]=useState({interval:prefs.style,days:60});
 const intraday=mode.interval!=='1D';
 const [history,setHistory]=useState([]),[search,setSearch]=useState(null),[searching,setSearching]=useState(false);
 const [result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[tab,setTab]=useState('chart');
 // Keep the last strategy between visits, unless one was just sent over from chat.
 useEffect(()=>{if(!initial){try{const s=localStorage.getItem('algo-builder');if(s)setSpec(cleanSpec(JSON.parse(s)));}catch{}}setLoaded(true);},[initial]);
 let pine='',invalid='',words=null;try{pine=toPine(spec,Number(capital)||10000,intraday);words=sentence(spec);}catch(e){invalid=e.message;}
 useEffect(()=>{if(loaded&&!invalid)try{localStorage.setItem('algo-builder',JSON.stringify(spec));}catch{}},[spec,loaded,invalid]);
 const request=loaded&&!invalid&&JSON.stringify({spec,symbol,capital:Number(capital),years,...mode});
 useEffect(()=>{
  if(!request)return;const stop=new AbortController();setBusy(true);
  const timer=setTimeout(async()=>{
   try{const r=await fetch('/api/library',{method:'POST',headers:{'Content-Type':'application/json'},body:request,signal:stop.signal}),d=await r.json();if(!r.ok)throw Error(d.error);setResult({...d,spec:JSON.parse(request).spec});setError('');}
   catch(e){if(e.name==='AbortError')return;setResult(null);setError(e.message);}
   setBusy(false);
  },500);
  return()=>{clearTimeout(timer);stop.abort();};
 },[request]);
 // Every whole-strategy replacement can be undone.
 const replace=next=>{setHistory(h=>[...h.slice(-19),spec]);setSpec(next);};
 const undo=()=>{const last=history.at(-1);if(last){setSpec(last);setHistory(history.slice(0,-1));setNotes('');}};
 async function build(request=text){
  if(!request.trim()||building)return;setBuilding(true);setBuildError('');setNotes('');
  try{const r=await fetch('/api/pine',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:request,current:invalid?null:spec,terse:getPrefs().terse})}),d=await r.json();if(!r.ok)throw Error(d.error);const name=saveMine(d.spec);replace({...d.spec,name});setNotes([d.notes,`Saved to My library as “${name}”.`].filter(Boolean).join(' '));setText('');}
  catch(e){setBuildError(e.message);}finally{setBuilding(false);}
 }
 // A search result belongs to the exact strategy and market it was run on.
 const found=search?.for===request?search:null;
 async function improve(){
  setSearching(true);const key=request;
  try{const r=await fetch('/api/library',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(key),action:'optimize'})}),d=await r.json();if(!r.ok)throw Error(d.error);setSearch({...d,for:key});}
  catch(e){setSearch({error:e.message,for:key});}finally{setSearching(false);}
 }
 const patch=p=>setSpec(s=>({...s,...p}));
 return <div className="studio">
  <div className="editor">
   <form className="ask" onSubmit={e=>{e.preventDefault();build();}}>
    <textarea aria-label="Describe your idea, or paste Pine Script" rows={2} value={text} maxLength={8000} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();build();}}} placeholder="Describe an idea, paste Pine Script, or ask for a change…"/>
    <button type="submit" disabled={building||!text.trim()}><Icon name="sparkle" size={14}/>{building?'Working…':'Build'}</button>
   </form>
   <div className="asks">{asks.map(a=><button type="button" key={a} disabled={building} onClick={()=>build(a)}>{a}</button>)}{history.length>0&&<button type="button" className="undo" onClick={undo}><Icon name="retry" size={12}/>Undo</button>}</div>
   {buildError&&<p className="notice" role="alert">{buildError}</p>}
   {notes&&<p className="notice">{notes}</p>}
   <div className="presets" aria-label="Start from a template"><span>Start from</span>{templates.map(t=><button type="button" key={t.name} className={spec.name===t.name?'on':''} onClick={()=>{replace(t);setNotes('');}}>{t.name}</button>)}</div>
   <div className="name-row"><input className="strategy-name" aria-label="Strategy name" value={spec.name} maxLength={60} onChange={e=>patch({name:e.target.value})}/><button type="button" disabled={!!invalid} onClick={()=>{const name=saveMine(spec);patch({name});setNotes(`Saved to My library as “${name}”.`);}}><Icon name="bookmark" size={14}/>Save</button></div>
   <Rules kind="buy" step="1" title="Buy when" joiner="and" list={spec.entry} min={1} onChange={entry=>patch({entry})}/>
   <Rules kind="sell" step="2" title="Sell when" joiner="or" list={spec.exit} min={0} onChange={exit=>patch({exit})}/>
   <section className="rules protect"><h3><span><b className="sb-step">3</b>Protect</span></h3><Risk label="Stop loss" value={spec.stopPct} max={20} step={.5} onChange={stopPct=>patch({stopPct})}/><Risk label="Profit target" value={spec.targetPct} max={50} step={1} onChange={targetPct=>patch({targetPct})}/></section>
   <Notes about={[...spec.entry,...spec.exit].flatMap(r=>[r.left.type,r.right.type]).join(' ').replace(/volsma/g,'volume').replace(/highest|lowest/g,'breakout')} slugs={['money-management']}/>
  </div>
  <div className="results" id="sb-results">
   {words&&<p className="sb-thesis">{words}</p>}
   <form className="market" onSubmit={e=>{e.preventDefault();setSymbol(typed.trim().toUpperCase());}}>
    <input className="ticker" aria-label="NSE symbol" value={typed} maxLength={20} onChange={e=>setTyped(e.target.value.toUpperCase())} onBlur={()=>setSymbol(typed.trim())}/>
    {!intraday&&<div className="periods" role="group" aria-label="Test period">{[1,2,3,5].map(y=><button type="button" key={y} aria-pressed={years===y} onClick={()=>setYears(y)}>{y}Y</button>)}</div>}
    <label className="capital">₹<input type="number" aria-label="Capital in rupees" min="100" value={capital} onChange={e=>setCapital(e.target.value)}/></label>
    {busy&&<span className="spinner" role="status" aria-label="Testing"/>}
   </form>
   <ModeSwitch value={mode} onChange={setMode}/>
   {invalid||error?<p className="notice">{invalid||error}</p>:!result?<p className="muted">Testing {symbol}…</p>:<div className={busy?'stale':''}>
    <Verdict r={result}/>
    <dl className="scoreboard">
     <div className="main-stat"><dt>Strategy</dt><dd className={result.returnPct<0?'loss':'profit'}>{signed(result.returnPct)}</dd><small>{money(result.final)}</small></div>
     <div><dt>Buy and hold</dt><dd className={result.holdPct<0?'loss':''}>{signed(result.holdPct)}</dd><small>{result.returnPct>result.holdPct?'You beat it':'It beat you'}</small></div>
     <div><dt>Trades</dt><dd>{result.trades}</dd><small>{result.winRate===null?'none closed':result.winRate.toFixed(0)+'% winners'}</small></div>
     <div><dt>Worst fall</dt><dd className="loss">−{result.maxDrawdownPct.toFixed(1)}%</dd><small>{result.signalToday==='buy'?'Buy signal now':result.signalToday==='sell'?'Sell signal now':result.open?'Holding now':'In cash now'}</small></div>
    </dl>
    <div className="tabs" role="tablist">{tabs.map(([k,v])=><button key={k} role="tab" aria-selected={tab===k} onClick={()=>setTab(k)}>{v}</button>)}</div>
    {tab==='coach'&&result.coach&&<Coach result={result} found={found} searching={searching} onSearch={improve} onApply={s=>{replace(s);setNotes('Applied. Use Undo to go back.');}}/>}
    {tab==='chart'&&<PriceChart key={result.symbol+result.interval} intraday={result.intraday} candles={result.candles} markers={result.markers} lines={result.lines} height={420} label={result.symbol+' candles with buy and sell points'}/>}
    {tab==='equity'&&<EquityChart curve={result.curve} height={420}/>}
    {tab==='trades'&&(result.ledger.length?<div className="ledger-wrap"><table className="ledger"><thead><tr><th>Bought</th><th>At</th><th>Sold</th><th>At</th><th>Why</th><th>Result</th></tr></thead><tbody>{result.ledger.map((t,i)=><tr key={i}><td>{t.in}</td><td>{t.entry.toFixed(2)}</td><td>{t.out}</td><td>{t.exit.toFixed(2)}</td><td>{t.reason}</td><td className={t.net<0?'loss':'profit'}>{signed(t.pct)}</td></tr>)}</tbody></table></div>:<p className="muted">No completed trades. Loosen the buy rules.</p>)}
    {tab==='pine'&&<section className="pine"><header><b>Pine Script v6</b><Copy text={pine} label="Copy code"/></header><pre><code>{pine}</code></pre><p>In TradingView: open Pine Editor, paste, then “Add to chart”. TradingView’s numbers will differ somewhat from these.</p></section>}
    {result.splits.map(s=><p className="notice" key={s.date}>Prices before {s.date} were adjusted for a likely split or bonus.</p>)}
   </div>}
  </div>
  {result&&!invalid&&<button type="button" className="sb-peek" onClick={()=>document.getElementById('sb-results').scrollIntoView({behavior:'smooth'})}>Result <b className={result.returnPct<0?'loss':'profit'}>{signed(result.returnPct)}</b><span>See chart ↓</span></button>}
 </div>;
}
