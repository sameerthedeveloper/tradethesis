'use client';
// Auto trader: one strategy, hard limits, a dry run first, and a panic button that is always in reach.
import {useCallback,useEffect,useRef,useState} from 'react';
import Icon from './icons';
import './algo.css';

const money=n=>(n<0?'−₹':'₹')+Math.abs(Math.round(n)).toLocaleString('en-IN');
const clock=t=>t?new Date(t).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:'Asia/Kolkata'}):'';
async function call(body){
 const r=await fetch('/api/algo',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined),d=await r.json();
 if(!r.ok)throw Error(d.error||'Request failed.');return d;
}
const RULES=l=>[
 ['Strategy','Opening-range breakout. Buys when a 5-minute candle closes above the 09:15–09:30 high. Long only, intraday.'],
 ['Entries','Between 09:30 and 14:45 IST. Never a breakout older than '+l.freshMinutes+' minutes, nor one the price already ran '+l.chasePct+'% past.'],
 ['Size','Risks at most 1% of your capital per trade. Never more than 75% of it in one stock.'],
 ['Stop loss','Placed with the broker the instant the buy fills. If it cannot be placed, the shares are sold at once and trading stops.'],
 ['Limits','At most '+l.maxSymbols+' stocks and '+l.maxTradesPerDay+' trades a day. One buy per stock per day.'],
 ['Exit','Target at 2× the risk, or the stop, or sold at market by 15:00.'],
 ['Halts','Daily loss limit reached, '+l.errorsToHalt+' errors in a row, or an order that cannot be confirmed. It stops, sells what it can and waits for you.']
];

export default function Algo({active,onReal}){
 const [s,setS]=useState(null),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 const [symbols,setSymbols]=useState(''),[capital,setCapital]=useState(''),[loss,setLoss]=useState('');
 const [sure,setSure]=useState(false),[phrase,setPhrase]=useState(''),[confirmPanic,setConfirmPanic]=useState(false);
 const seeded=useRef(false);
 const refresh=useCallback(async()=>{try{const d=await call();setS(d);setErr('');if(!seeded.current){seeded.current=true;setSymbols(d.config.symbols.join(', '));setCapital(String(d.config.capital));setLoss(String(d.config.dailyLossPct));}}catch(e){setErr(e.message);}},[]);
 useEffect(()=>{if(!active)return;refresh();const t=setInterval(refresh,5000);return()=>clearInterval(t);},[active,refresh]);
 useEffect(()=>{onReal?.(s?.armed?.mode==='live');},[s,onReal]);
 const run=async body=>{setBusy(true);try{setS(await call(body));setErr('');}catch(e){setErr(e.message);}finally{setBusy(false);}};
 const save=()=>run({action:'config',config:{symbols:symbols.split(/[\s,]+/).filter(Boolean),capital:Number(capital),dailyLossPct:Number(loss)}});
 if(!s)return <section className="algo"><p className="algo-wait">{err||'Loading the trader…'}</p></section>;

 const live=s.armed?.mode==='live',dry=s.armed?.mode==='dry',open=s.positions.length;
 const state=s.halted?'halted':live?'live':dry?'dry':'off';
 const label={halted:'Halted',live:'Live · real money',dry:'Dry run',off:'Off'}[state];
 const stage=state==='live'?3:s.dryDays>0?2.5:state==='dry'?2:1;
 const day=s.blockers.filter(b=>!/switched off/.test(b));
 const dirty=symbols.split(/[\s,]+/).filter(Boolean).join()!==s.config.symbols.join(',')||Number(capital)!==s.config.capital||Number(loss)!==s.config.dailyLossPct;
 const stopped=!s.armed;

 return <section className={'algo '+state} aria-label="Auto trader">
  <div className="algo-band" aria-hidden="true"/>
  <header className="algo-head">
   <div><small>AUTO TRADER</small><h2>{state==='live'?'Trading with real money':state==='dry'?'Rehearsing, no real orders':state==='halted'?'Stopped itself':'Standing down'}</h2></div>
   <div className={'algo-status '+state}><i/>{label}{s.armed&&<span>{s.running?'watching · '+clock(s.lastTick):'not running'}</span>}</div>
  </header>
  {err&&<p className="algo-err" role="alert">{err}</p>}
  {s.halted&&<div className="algo-halt" role="alert"><b>Halted.</b> {s.halted.reason}<button className="algo-ghost" disabled={busy||open>0} onClick={()=>run({action:'reset'})}>Clear and continue</button>{open>0&&<small>Close the open position on Groww first.</small>}</div>}

  <ol className="algo-track" aria-label="Steps before real money">
   <li className={stage>=1?'is-done':''}><b>1</b><span>Set limits</span></li>
   <li className={stage>=2?'is-done':stage>=1?'is-now':''}><b>2</b><span>Dry run one full day</span></li>
   <li className={stage>=3?'is-done':stage>=2.5?'is-now':''}><b>3</b><span>Go live</span></li>
  </ol>

  <div className="algo-grid">
   <div className="algo-card">
    <h3>Your limits</h3>
    <label>Stocks <small>up to {s.limits.maxSymbols}, NSE symbols</small><input value={symbols} disabled={!stopped} onChange={e=>setSymbols(e.target.value.toUpperCase())} placeholder="RELIANCE, INFY"/></label>
    <div className="algo-two">
     <label>Capital to trade with<input inputMode="numeric" value={capital} disabled={!stopped} onChange={e=>setCapital(e.target.value.replace(/\D/g,''))}/></label>
     <label>Stop for the day at a loss of <small>%</small><input inputMode="decimal" value={loss} disabled={!stopped} onChange={e=>setLoss(e.target.value.replace(/[^\d.]/g,''))}/></label>
    </div>
    <p className="algo-fine">Max loss in one trade: <b>{money(Number(capital||0)*.01)}</b>. Day stops at <b>{money(Number(capital||0)*Number(loss||0)/100)}</b> lost. Limits allow {money(s.limits.minCapital)} to {money(s.limits.maxCapital)} and {s.limits.minLossPct}–{s.limits.maxLossPct}%.</p>
    <button className="algo-solid" disabled={busy||!stopped||!dirty} onClick={save}>{dirty?'Save limits':'Saved'}</button>
   </div>

   <div className="algo-card algo-rules">
    <h3>Rules it cannot break</h3>
    <dl>{RULES(s.limits).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
   </div>
  </div>

  {stopped&&!s.halted&&<div className="algo-arm">
   <div className="algo-card">
    <h3>Dry run</h3>
    <p>Watches real prices and takes the same decisions, with pretend orders. {s.dryDays?<b>{s.dryDays} full dry day{s.dryDays>1?'s':''} done.</b>:'Run it through one full market day (until 15:35) to unlock live.'}</p>
    <button className="algo-solid" disabled={busy||!s.config.symbols.length||dirty||!s.groww} onClick={()=>run({action:'arm',mode:'dry'})}>Start dry run</button>
    {!s.groww&&<p className="algo-fine">Connect Groww first. It needs real prices.</p>}
   </div>
   <div className="algo-card danger">
    <h3>Go live</h3>
    {s.blockers.length?<ul className="algo-block">{s.blockers.map(b=><li key={b}>{b}</li>)}</ul>:<>
     <p><b>This sends real buy and sell orders to your Groww account</b> and can lose money, including through a fault in this software, a stale price or a broker outage. It risks up to {money(s.config.capital*.01)} per trade and stops for the day at {money(s.config.capital*s.config.dailyLossPct/100)}. Intraday only, nothing is carried overnight on purpose.</p>
     <label className="algo-check"><input type="checkbox" checked={sure} onChange={e=>setSure(e.target.checked)}/>I understand I can lose this money and I will watch it today.</label>
     <label>Type <code>{s.phrase}</code><input value={phrase} onChange={e=>setPhrase(e.target.value)} autoComplete="off" spellCheck={false}/></label>
     <button className="algo-live" disabled={busy||!sure||phrase!==s.phrase||dirty} onClick={()=>run({action:'arm',mode:'live',phrase,capital:s.config.capital})}>Arm with real money</button></>}
    {!s.blockers.length&&dirty&&<p className="algo-fine">Save your limits first.</p>}
    {day.length===0&&!s.liveAllowed&&<p className="algo-fine">Real orders are switched off on this computer.</p>}
   </div>
  </div>}

  {!stopped&&<div className="algo-run">
   <div className="algo-stats">
    <div><small>Today</small><b className={s.pnl<0?'neg':s.pnl>0?'pos':''}>{money(s.pnl)}</b><span>{s.trades.length} closed</span></div>
    <div><small>Open</small><b>{open}</b><span>{open?s.positions.map(p=>p.symbol).join(', '):'nothing held'}</span></div>
    <div><small>Day stops at</small><b>{money(-s.config.capital*s.config.dailyLossPct/100)}</b><span>{s.config.dailyLossPct}% of {money(s.config.capital)}</span></div>
   </div>
   <div className="algo-btns">
    <button className="algo-ghost" disabled={busy} onClick={()=>run({action:'disarm'})}>Stop watching</button>
    {confirmPanic?<span className="algo-sure"><button className="algo-panic" disabled={busy} onClick={()=>{setConfirmPanic(false);run({action:'panic'});}}>Yes, sell everything now</button><button className="algo-ghost" onClick={()=>setConfirmPanic(false)}>Cancel</button></span>
     :<button className="algo-panic" onClick={()=>setConfirmPanic(true)}><Icon name="close" size={14}/>Panic: sell all and stop</button>}
   </div>
   {open>0&&<table className="algo-table"><thead><tr><th>Stock</th><th>Qty</th><th>Bought</th><th>Stop</th><th>Target</th></tr></thead><tbody>{s.positions.map(p=><tr key={p.symbol}><td>{p.symbol}</td><td>{p.qty}</td><td>₹{p.entry.toFixed(2)}</td><td>₹{p.stop}</td><td>₹{p.target}</td></tr>)}</tbody></table>}
  </div>}

  {s.trades.length>0&&<div className="algo-card"><h3>Closed today</h3><table className="algo-table"><thead><tr><th>Stock</th><th>Qty</th><th>In</th><th>Out</th><th>Why</th><th>Net</th></tr></thead><tbody>{s.trades.map((t,i)=><tr key={i}><td>{t.symbol}</td><td>{t.qty}</td><td>₹{t.entry.toFixed(2)}</td><td>₹{t.exit.toFixed(2)}</td><td>{t.why}</td><td className={t.net<0?'neg':'pos'}>{money(t.net)}</td></tr>)}</tbody></table></div>}

  <div className="algo-card"><h3>Log</h3>
   {s.log.length?<ol className="algo-log">{s.log.map((l,i)=><li key={i} className={l.kind}><time>{clock(l.at)}</time>{l.text}</li>)}</ol>:<p className="algo-fine">Nothing yet.</p>}
  </div>
  <p className="algo-foot">The trader runs inside this app. It only works while the app is running on a computer that is awake and online. Prices and fills depend on Groww and can be late or wrong. Orders stay open at the broker if this app stops: check Groww yourself. Not investment advice.</p>
 </section>;
}
