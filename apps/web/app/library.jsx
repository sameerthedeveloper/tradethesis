'use client';
import {Fragment,useEffect,useState} from 'react';
import Icon from './icons';
import Notes from './notes';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
import ModeSwitch from './mode-switch';
import {PriceChart,EquityChart} from './charts';
import {getMine,removeMine} from '@tradethesis/core/mine.mjs';
import {sentence} from '@tradethesis/core/pine.mjs';
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:0});
const signed=n=>(n>=0?'+':'')+n.toFixed(1)+'%';
const grades={peer:'Peer-reviewed study',published:'Published rule, no results',mixed:'Mixed evidence',adapted:'Adapted rule'};
const defaults=s=>Object.fromEntries(s.params.map(p=>[p.key,p.value]));

// The rule is written as a sentence; each number in it is live and tied to its slider.
function Rule({strategy,values,focus}){
 return <p className="rule">{strategy.rule.split(/\{(\w+)\}/).map((part,i)=>i%2?<button type="button" key={i} className={focus===part?'on':''} onClick={()=>document.getElementById('param-'+part)?.focus()} aria-label={'Adjust '+part}>{values[part]}</button>:<Fragment key={i}>{part}</Fragment>)}</p>;
}
export default function Library({onEdit}){
 const [list,setList]=useState([]),[id,setId]=useState(null),[values,setValues]=useState({}),[focus,setFocus]=useState(null);
 const [prefs]=useState(getPrefs);
 const [symbol,setSymbol]=useState(prefs.symbol),[typed,setTyped]=useState(prefs.symbol),[capital,setCapital]=useState(prefs.capital),[years,setYears]=useState(3),[stopPct,setStop]=useState(0);
 const [result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mine,setMine]=useState([]);
 useEffect(()=>setMine(getMine()),[]);
 const [mode,setMode]=useState({interval:prefs.style,days:60}),intraday=mode.interval!=='1D';
 useEffect(()=>{fetch('/api/library').then(r=>r.json()).then(d=>{setList(d.strategies);setId(d.strategies[0].id);setValues(Object.fromEntries(d.strategies.map(s=>[s.id,defaults(s)])));}).catch(()=>setError('Could not load the library.'));},[]);
 const own=mine.find(s=>'mine:'+s.name===id);
 const strategy=own?{name:own.name,params:[]}:list.find(s=>s.id===id),params=values[id];
 const request=strategy&&JSON.stringify(own?{spec:own,symbol,capital:Number(capital),years,...mode}:{id,params,symbol,capital:Number(capital),years,stopPct,...mode});
 // Re-run shortly after any change; a newer change cancels the older request.
 useEffect(()=>{
  if(!request)return;const stop=new AbortController();setBusy(true);
  const timer=setTimeout(async()=>{
   try{const r=await fetch('/api/library',{method:'POST',headers:{'Content-Type':'application/json'},body:request,signal:stop.signal}),d=await r.json();if(!r.ok)throw Error(d.error);setResult({...d,request});setError('');}
   catch(e){if(e.name==='AbortError')return;setResult(null);setError(e.message);}
   setBusy(false);
  },350);
  return()=>{clearTimeout(timer);stop.abort();};
 },[request]);
 if(!strategy)return <div className="library"><p className="muted">{error||'Opening the library…'}</p></div>;
 const set=(key,v)=>setValues(a=>({...a,[id]:{...a[id],[key]:v}}));
 // Only show numbers that belong to the strategy on screen.
 const shown=result&&(own?result.request===request:result.id===id)?result:null;
 return <div className="library">
  <nav className="shelf" aria-label="Strategies">
   <h3>My library</h3>
   {!mine.length&&<p>Strategies you build appear here.</p>}
   {mine.map(s=><button key={s.name} className={'mine '+('mine:'+s.name===id?'open':'')} aria-current={'mine:'+s.name===id} onClick={()=>{setId('mine:'+s.name);setError('');}}><span className="no"><Icon name="bookmark" size={15}/></span><b>{s.name}</b><span className="grade">Built by you</span></button>)}
   <h3>Published strategies</h3>
   {list.map((s,i)=><button key={s.id} className={s.id===id?'open':''} aria-current={s.id===id} onClick={()=>{setId(s.id);setError('');}}><span className="no">{String(i+1).padStart(2,'0')}</span><b>{s.name}</b><span className={'grade '+s.evidence}>{s.family} · {grades[s.evidence]}</span></button>)}</nav>
  <article className="sheet" key={id}>
   <h2>{strategy.name}</h2>
   {own?<><p className="rule">{sentence(own)}</p><div className="own-actions"><button onClick={()=>onEdit(own)}><Icon name="edit" size={14}/>Open in builder</button><button onClick={()=>{if(window.confirm('Delete “'+own.name+'” from My library?')){setMine(removeMine(own.name));setId(list[0].id);}}}><Icon name="trash" size={14}/>Delete</button></div></>:<><Rule strategy={strategy} values={params} focus={focus}/>
   <div className="knobs">{strategy.params.map(p=><label key={p.key}><span>{p.label}<output>{params[p.key]}</output></span><input id={'param-'+p.key} type="range" min={p.min} max={p.max} step={p.step} value={params[p.key]} onChange={e=>set(p.key,Number(e.target.value))} onFocus={()=>setFocus(p.key)} onBlur={()=>setFocus(null)}/></label>)}
    <label><span>Stop loss<output>{stopPct?stopPct+'%':'off'}</output></span><input type="range" min={0} max={20} value={stopPct} onChange={e=>setStop(Number(e.target.value))}/></label></div></>}
   <Notes about={strategy.name+' '+(strategy.family??'')+(own?JSON.stringify(own):'')}/>
   <ModeSwitch value={mode} onChange={setMode}/>
   {intraday&&!own&&<p className="notice">These strategies were published for daily charts. On intraday candles their evidence does not apply.</p>}
   <form className="test-bar" onSubmit={e=>{e.preventDefault();setSymbol(typed.trim().toUpperCase());}}>
    <label>NSE symbol<input value={typed} onChange={e=>setTyped(e.target.value)} onBlur={()=>setSymbol(typed.trim().toUpperCase())} maxLength={20}/></label>
    <label>Capital ₹<input type="number" min="100" value={capital} onChange={e=>setCapital(e.target.value)}/></label>
    {!intraday&&<label>Period<select value={years} onChange={e=>setYears(Number(e.target.value))}>{[1,2,3,5].map(y=><option key={y} value={y}>{y} year{y>1?'s':''}</option>)}</select></label>}
    {!own&&<button type="button" onClick={()=>{setValues(a=>({...a,[id]:defaults(strategy)}));setStop(0);}}>Reset</button>}
   </form>
   <section className={'outcome '+(busy?'busy':'')} aria-live="polite">
    {error?<p className="notice">{error}</p>:!shown?<p className="muted">Testing {symbol}…</p>:<>
     <div className="versus"><div><span>This strategy on {shown.symbol}</span><strong className={shown.returnPct<0?'loss':'profit'}>{signed(shown.returnPct)}</strong><em>{money(Number(capital))} → {money(shown.final)}</em></div><div><span>Just buying and holding</span><strong className={shown.holdPct<0?'loss':''}>{signed(shown.holdPct)}</strong><em>{shown.returnPct>shown.holdPct?'Strategy did better':'Holding did better'}</em></div></div>
     <PriceChart key={shown.symbol+shown.interval} intraday={shown.intraday} candles={shown.candles} markers={shown.markers} height={320} label={shown.symbol+' candles with buy and sell points'}/>
     <EquityChart curve={shown.curve} height={200}/>
     <dl className="facts"><div><dt>Trades</dt><dd>{shown.trades}</dd></div><div><dt>Winners</dt><dd>{shown.winRate===null?'—':shown.winRate.toFixed(0)+'%'}</dd></div><div><dt>Worst fall</dt><dd className="loss">−{shown.maxDrawdownPct.toFixed(1)}%</dd></div><div><dt>Right now</dt><dd>{shown.signalToday==='buy'?'Buy signal':shown.signalToday==='sell'?'Sell signal':shown.open?'Holding':'In cash'}</dd></div></dl>
     {shown.trades<10&&<p className="notice">Only {shown.trades} trade{shown.trades===1?'':'s'}. Too few to judge anything.</p>}
     {shown.splits.map(s=><p className="notice" key={s.date}>Price fell to about 1/{s.parts} on {s.date}, so it was treated as a split or bonus and earlier prices were adjusted. Check this on NSE.</p>)}
     {shown.splitWarning&&<p className="notice">Price jumped more than 35% on {shown.splitWarning}, and could not be adjusted. Treat this result with suspicion.</p>}
     {shown.recent.length>0&&<table className="ledger"><thead><tr><th>Bought</th><th>Sold</th><th>Shares</th><th>Result</th></tr></thead><tbody>{shown.recent.map(t=><tr key={t.in}><td>{t.in}</td><td>{t.out}{t.reason==='stop'?' (stop)':t.reason==='day end'?' (day end)':''}</td><td>{t.qty}</td><td className={t.net<0?'loss':'profit'}>{signed(t.pct)}</td></tr>)}</tbody></table>}
    </>}
   </section>
   {!own&&<footer className="provenance"><p><b>What the source says.</b> {strategy.finding}</p><p><b>Be careful.</b> {strategy.caveat}</p><a href={strategy.source.url} target="_blank" rel="noreferrer">{strategy.source.title} <Icon name="external" size={12}/></a><p className="fine">Includes {intraday?'0.05':'0.15'}% cost per side.{intraday?'':' Daily opening prices are partly estimated.'} Tuning sliders until the past looks good does not make the future good.</p></footer>}
  </article>
 </div>;
}
