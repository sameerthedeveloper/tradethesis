'use client';
// Replay: a past trading day, one candle at a time, with paper money. You cannot see what comes next.
import {useEffect,useMemo,useRef,useState} from 'react';
import {PriceChart} from './charts';
import Icon from './icons';
import {newAccount,place,advance,close,cancel,protect,flatten,scorecard,realised,openProfit,free} from '@tradethesis/core/replay.mjs';
import './practice.css';

const money=n=>(n<0?'−₹':'₹')+Math.abs(Math.round(n)).toLocaleString('en-IN');
const signed=n=>(n>0?'+':'')+money(n);
const num=n=>n==null?'—':Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const tone=n=>n>0?'up':n<0?'down':'';
const clock=t=>t?new Date(t*1000).toISOString().slice(11,16):'--:--';
const longDate=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{value==null?localStorage.removeItem(key):localStorage.setItem(key,JSON.stringify(value));}catch{}};
async function get(url){const r=await fetch(url),d=await r.json();if(!r.ok)throw Error(d.error||'Request failed.');return d;}
const barAt=(track,time)=>track.bars.findLast(b=>b.time<=time);
const speeds=[1,2,5,10];

function Setup({onStart,history,onClear}){
 const [symbol,setSymbol]=useState('NIFTY'),[date,setDate]=useState(''),[blind,setBlind]=useState(true),[interval,setInterval_]=useState('5minute'),[cash,setCash]=useState(500000),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function start(e){
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{
   const d=await get('/api/replay?'+new URLSearchParams({symbol:symbol.trim().toUpperCase(),interval,date:blind?'random':date}));
   if(d.bars.length<10)throw Error('That day has too few candles to replay.');
   onStart(d,{blind,interval,cash:Math.max(10000,Number(cash)||500000)});
  }catch(x){setError(x.message);}finally{setBusy(false);}
 }
 const total=history.reduce((a,h)=>a+h.net,0),green=history.filter(h=>h.net>0).length;
 return <div className="rp-setup">
  <form onSubmit={start}>
   <p className="rp-kicker">Replay · paper money</p>
   <h1>Trade a day you<br/>haven’t seen yet.</h1>
   <fieldset><legend>What</legend>
    <div className="rp-chips">{['NIFTY','RELIANCE','TCS','INFY','HDFCBANK'].map(s=><button type="button" key={s} aria-pressed={symbol===s} onClick={()=>setSymbol(s)}>{s}</button>)}<input aria-label="Other NSE symbol" placeholder="Other symbol" maxLength={20} value={['NIFTY','RELIANCE','TCS','INFY','HDFCBANK'].includes(symbol)?'':symbol} onChange={e=>setSymbol(e.target.value.toUpperCase())}/></div>
    {symbol==='NIFTY'&&<small>You can add Nifty calls and puts once the day starts.</small>}
   </fieldset>
   <fieldset><legend>When</legend>
    <div className="rp-chips"><button type="button" aria-pressed={blind} onClick={()=>setBlind(true)}>Mystery day</button><button type="button" aria-pressed={!blind} onClick={()=>setBlind(false)}>Pick a date</button>{!blind&&<input type="date" aria-label="Date to replay" value={date} max={new Date().toISOString().slice(0,10)} onChange={e=>setDate(e.target.value)}/>}</div>
    <small>{blind?'A random day from the last two months. The date stays hidden until you finish.':'Leave empty for the last session.'}</small>
   </fieldset>
   <div className="rp-row">
    <fieldset><legend>Candle</legend><div className="rp-chips">{[['5minute','5 min'],['1minute','1 min']].map(([v,l])=><button type="button" key={v} aria-pressed={interval===v} onClick={()=>setInterval_(v)}>{l}</button>)}</div></fieldset>
    <fieldset><legend>Paper money</legend><label className="rp-cash">₹<input type="number" min={10000} step={10000} value={cash} onChange={e=>setCash(e.target.value)} aria-label="Starting paper money"/></label></fieldset>
   </div>
   {error&&<p className="rp-error" role="alert">{error}</p>}
   <button className="rp-go" disabled={busy||!symbol}><Icon name="play" size={15}/>{busy?'Loading the day…':'Start replay'}</button>
  </form>
  <aside aria-label="Your past replays">
   <h2>Your record</h2>
   {!history.length?<p className="rp-none">Finish a day and it is logged here.</p>:<>
    <p className="rp-total"><b className={tone(total)}>{signed(total)}</b><span>{green} of {history.length} days in profit</span></p>
    <ol>{history.map(h=><li key={h.id}><span><b>{h.symbol}</b><small>{h.date} · {h.count} trade{h.count===1?'':'s'}</small></span><em className={tone(h.net)}>{signed(h.net)}</em></li>)}</ol>
    <button type="button" onClick={()=>window.confirm('Clear your replay record?')&&onClear()}>Clear record</button>
   </>}
  </aside>
 </div>;
}

function Ticket({track,bar,account,onOrder,disabled}){
 const [lots,setLots]=useState(1),[type,setType]=useState('market'),[price,setPrice]=useState(''),[stop,setStop]=useState(''),[target,setTarget]=useState(''),[error,setError]=useState('');
 const unit=track.lot>1?track.lot:1,qty=Math.max(0,Math.floor(Number(lots)||0))*unit;
 useEffect(()=>{setPrice('');setStop('');setTarget('');setError('');},[track.symbol]);
 const send=side=>{
  const message=onOrder({symbol:track.symbol,side,qty,order:type,price:Number(price)||undefined,stopLoss:Number(stop)||undefined,target:Number(target)||undefined,kind:track.kind,strike:track.strike,type:track.type,expiry:track.expiry});
  setError(message);if(!message){setStop('');setTarget('');setPrice('');}
 };
 return <section className="rp-ticket">
  <div className="rp-type" role="group" aria-label="Order type">{['market','limit','stop'].map(t=><button type="button" key={t} aria-pressed={type===t} onClick={()=>setType(t)}>{t}</button>)}</div>
  <div className="rp-fields">
   <label>{unit>1?`Lots of ${unit}`:'Shares'}<input type="number" min={1} value={lots} onChange={e=>setLots(e.target.value)}/></label>
   {type!=='market'&&<label>{type==='limit'?'Limit price':'Trigger price'}<input type="number" step="0.05" placeholder={bar?bar.close.toFixed(2):''} value={price} onChange={e=>setPrice(e.target.value)}/></label>}
   <label>Stop loss<input type="number" step="0.05" placeholder="optional" value={stop} onChange={e=>setStop(e.target.value)}/></label>
   <label>Target<input type="number" step="0.05" placeholder="optional" value={target} onChange={e=>setTarget(e.target.value)}/></label>
  </div>
  <div className="rp-sides">
   <button type="button" className="buy" disabled={disabled||!qty} onClick={()=>send('buy')}><b>Buy</b><span>{num(bar?.close)}</span><kbd>B</kbd></button>
   <button type="button" className="sell" disabled={disabled||!qty} onClick={()=>send('sell')}><b>Sell</b><span>{num(bar?.close)}</span><kbd>S</kbd></button>
  </div>
  <p className="rp-fine">{qty} × {num(bar?.close)} · free paper money {money(free(account))}</p>
  {error&&<p className="rp-error" role="alert">{error}</p>}
 </section>;
}

function Position({p,price,onClose,onProtect}){
 const net=(price-p.avg)*p.qty;
 const edit=key=>e=>{const v=Number(e.target.value)||null;if(v!==p[key])onProtect(p.symbol,{stopLoss:p.stopLoss,target:p.target,[key]:v});};
 return <li className="rp-pos">
  <div><b><em className={p.qty>0?'long':'short'}>{p.qty>0?'Long':'Short'}</em> {Math.abs(p.qty)} {p.symbol}</b><strong className={tone(net)}>{signed(net)}</strong></div>
  <small>in at {num(p.avg)} · now {num(price)}</small>
  <div className="rp-guard">
   <label>Stop<input type="number" step="0.05" key={'s'+p.stopLoss} defaultValue={p.stopLoss??''} onBlur={edit('stopLoss')} onKeyDown={e=>e.key==='Enter'&&e.target.blur()}/></label>
   <label>Target<input type="number" step="0.05" key={'t'+p.target} defaultValue={p.target??''} onBlur={edit('target')} onKeyDown={e=>e.key==='Enter'&&e.target.blur()}/></label>
   <button type="button" onClick={()=>onClose(p.symbol)}>Close</button>
  </div>
 </li>;
}

function Report({session,onNew}){
 const s=scorecard(session.account),main=session.tracks[session.main],first=main.bars[0],last=main.bars.at(-1),move=(last.close/first.open-1)*100;
 const grade=!s.count?'You sat this one out.':s.net>0?'A green day.':'A red day.';
 return <div className="rp-report">
  <p className="rp-kicker">{longDate(session.date)}</p>
  <h2>{grade}</h2>
  <p className={'rp-big '+tone(s.net)}>{signed(s.net)}<small>{s.returnPct>=0?'+':''}{s.returnPct.toFixed(2)}% after estimated charges</small></p>
  <p className="rp-fine">{session.main} moved <b className={tone(move)}>{move>=0?'+':''}{move.toFixed(2)}%</b> from open to close.</p>
  <dl>{[['Trades',s.count],['Won',s.winRate==null?'—':s.winRate.toFixed(0)+'%'],['Average win',s.avgWin==null?'—':money(s.avgWin)],['Average loss',s.avgLoss==null?'—':money(s.avgLoss)],['Worst slide',money(-s.drawdown)],['Charges',money(s.fees)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  <button type="button" className="rp-go" onClick={onNew}><Icon name="retry" size={15}/>Replay another day</button>
 </div>;
}

export default function Replay({active}){
 const [session,setSession]=useState(()=>read('algo-replay',null)),[history,setHistory]=useState(()=>read('algo-replay-days',[]));
 const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1),[adding,setAdding]=useState(false),[strike,setStrike]=useState(''),[error,setError]=useState('');
 useEffect(()=>write('algo-replay',session),[session]);
 useEffect(()=>write('algo-replay-days',history),[history]);
 const main=session?.tracks[session.main],now=main?.bars[session.cursor]?.time,done=!!session?.done;
 const prices=useMemo(()=>session?Object.fromEntries(Object.values(session.tracks).map(t=>[t.symbol,barAt(t,now)?.close])):{},[session,now]);

 // The day is over: square everything off and log the result once.
 const finish=s=>{
  const account=flatten(s.account,Object.fromEntries(Object.values(s.tracks).map(t=>[t.symbol,barAt(t,s.tracks[s.main].bars[s.cursor].time)?.close])),s.tracks[s.main].bars[s.cursor].time,'end of day');
  const card=scorecard(account);
  setHistory(h=>[{id:s.id,symbol:s.main,date:s.date,net:card.net,count:card.count},...h.filter(x=>x.id!==s.id)].slice(0,30));
  return {...s,account,done:true};
 };
 const step=()=>{
  if(!session||session.done)return;
  const bars=session.tracks[session.main].bars,cursor=session.cursor+1;
  if(cursor>=bars.length)return;
  const time=bars[cursor].time,fresh={};
  for(const t of Object.values(session.tracks)){const b=t.bars.find(x=>x.time===time);if(b)fresh[t.symbol]=b;}
  const next={...session,cursor,account:advance(session.account,fresh)};
  setSession(cursor===bars.length-1?finish(next):next);
 };
 const stepRef=useRef(step);stepRef.current=step;
 useEffect(()=>{if(!playing||!active||done)return;const t=setInterval(()=>stepRef.current(),1000/speed);return()=>clearInterval(t);},[playing,speed,active,done]);
 useEffect(()=>{if(done)setPlaying(false);},[done]);

 const order=o=>{
  try{const account=place(session.account,o,barAt(session.tracks[o.symbol],now));setSession({...session,account});return '';}
  catch(e){return e.message;}
 };
 const quick=side=>{const t=session.tracks[session.active];setError(order({symbol:t.symbol,side,qty:t.lot,kind:t.kind,strike:t.strike,type:t.type,expiry:t.expiry}));};
 useEffect(()=>{
  if(!active||!session||done)return;
  const key=e=>{
   if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;
   const k=e.key.toLowerCase();
   if(k===' '){e.preventDefault();setPlaying(p=>!p);}
   else if(k==='arrowright'){e.preventDefault();stepRef.current();}
   else if(k==='b')quick('buy');else if(k==='s')quick('sell');
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 });

 const start=(d,{blind,interval,cash})=>{
  const track={symbol:d.symbol,kind:d.kind,lot:d.lot,bars:d.bars,context:d.context};
  setSession({id:Date.now(),date:d.date,blind,interval,simulated:d.simulated,main:d.symbol,active:d.symbol,tracks:{[d.symbol]:track},cursor:Math.min(2,d.bars.length-2),account:newAccount(cash),done:false});
  setPlaying(false);setError('');
 };
 async function addOption(type){
  setError('');
  try{
   const d=await get('/api/replay?'+new URLSearchParams({option:type,strike:strike||atm,date:session.date,interval:session.interval}));
   setSession(s=>({...s,active:d.symbol,tracks:{...s.tracks,[d.symbol]:{symbol:d.symbol,kind:'option',lot:d.lot,bars:d.bars,context:[],type:d.type,strike:d.strike,expiry:d.expiry,modelled:d.modelled}}}));
   setAdding(false);setStrike('');
  }catch(e){setError(e.message);}
 }

 const track=session?.tracks[session.active],bar=track&&barAt(track,now);
 // Mystery days are moved to a fixed date so the chart's axis does not give them away.
 const hide=session?.blind&&!done;
 const shift=t=>hide?946857600+(t%86400):t;
 const candles=useMemo(()=>track?[...(hide?[]:track.context??[]),...track.bars.filter(b=>b.time<=(done?Infinity:now))].map(b=>({...b,time:shift(b.time)})):[],[track,now,hide,done]);// eslint-disable-line react-hooks/exhaustive-deps
 const markers=useMemo(()=>{
  if(!session||!track)return [];
  const mine=session.account.trades.filter(t=>t.symbol===track.symbol),held=session.account.positions[track.symbol];
  const list=mine.flatMap(t=>[{time:shift(t.opened),side:t.side==='long'?'buy':'sell'},{time:shift(t.closed),side:t.side==='long'?'sell':'buy'}]);
  if(held)list.push({time:shift(held.time),side:held.qty>0?'buy':'sell'});
  return list.sort((a,b)=>a.time-b.time);
 },[session?.account,track,hide]);// eslint-disable-line react-hooks/exhaustive-deps
 const levels=useMemo(()=>{
  if(!session||!track)return [];
  const p=session.account.positions[track.symbol];
  return [...(p?[{price:p.avg,title:'Entry',color:'#111111'},p.stopLoss&&{price:p.stopLoss,title:'Stop',color:'#a8433a',dashed:true},p.target&&{price:p.target,title:'Target',color:'#1a7a50',dashed:true}]:[]),
   ...session.account.orders.filter(o=>o.symbol===track.symbol).map(o=>({price:o.price,title:o.side+' '+o.order,color:'#777777',dashed:true}))].filter(Boolean);
 },[session?.account,track]);// eslint-disable-line react-hooks/exhaustive-deps

 if(!session)return <div className="rp"><Setup onStart={start} history={history} onClear={()=>setHistory([])}/></div>;
 const account=session.account,open=openProfit(account,prices),booked=realised(account),day=booked+open;
 const atm=main.kind==='index'&&bar?Math.round((barAt(main,now)?.close??0)/50)*50:0;
 const total=main.bars.length;
 return <div className="rp">
  <div className="rp-deck">
   <div className="rp-clock"><b>{clock(now)}</b><span>{hide?'Mystery day':longDate(session.date)}{session.simulated&&' · made-up demo prices'}</span></div>
   <div className="rp-controls">
    <button type="button" className="main" onClick={()=>setPlaying(!playing)} disabled={done} aria-label={playing?'Pause':'Play'} title="Space"><Icon name={playing?'pause':'play'} size={18}/></button>
    <button type="button" onClick={step} disabled={done} title="Right arrow">Next candle →</button>
    <div role="group" aria-label="Speed">{speeds.map(v=><button type="button" key={v} aria-pressed={speed===v} onClick={()=>setSpeed(v)}>{v}×</button>)}</div>
   </div>
   <div className="rp-progress" role="progressbar" aria-valuenow={session.cursor+1} aria-valuemin={0} aria-valuemax={total}><i style={{width:(session.cursor+1)/total*100+'%'}}/><span>{session.cursor+1} / {total}</span></div>
   <div className="rp-pnl"><small>Today</small><b className={tone(day)}>{signed(day)}</b></div>
   <div className="rp-end">
    {!done&&<button type="button" onClick={()=>setSession(finish(session))}>Finish day</button>}
    <button type="button" onClick={()=>(done||!account.trades.length||window.confirm('Leave this replay? It will not be logged.'))&&(setSession(null),setPlaying(false))}>{done?'New':'Quit'}</button>
   </div>
  </div>
  <div className="rp-body">
   <section className="rp-chart">
    <div className="rp-tabs">
     {Object.values(session.tracks).map(t=><button type="button" key={t.symbol} aria-pressed={session.active===t.symbol} onClick={()=>setSession({...session,active:t.symbol})}><b>{t.symbol}</b><span>{num(done?t.bars.at(-1).close:prices[t.symbol])}</span></button>)}
     {main.kind==='index'&&!done&&<button type="button" className="add" onClick={()=>setAdding(!adding)} aria-expanded={adding}><Icon name="plus" size={12}/>Option</button>}
    </div>
    {adding&&!done&&<div className="rp-add"><label>Strike<input type="number" step={50} placeholder={atm} value={strike} onChange={e=>setStrike(e.target.value)}/></label><button type="button" onClick={()=>addOption('CE')}>Add call (CE)</button><button type="button" onClick={()=>addOption('PE')}>Add put (PE)</button></div>}
    {error&&<p className="rp-error" role="alert">{error}</p>}
    {track.modelled&&<p className="rp-fine">No traded prices were available for this contract, so these are calculated from the index.</p>}
    {track.kind==='index'&&<p className="rp-fine">NIFTY trades here like a future, in lots of {track.lot}.</p>}
    <PriceChart key={session.id+track.symbol+hide+done} candles={candles} markers={markers} levels={levels} intraday length={(hide?0:track.context?.length??0)+track.bars.length} height={440} label={track.symbol+' replay chart'}/>
   </section>
   <aside className="rp-side">
    {done?<Report session={session} onNew={()=>setSession(null)}/>:<Ticket track={track} bar={bar} account={account} onOrder={order}/>}
    {!done&&<section><h3>Positions</h3>{Object.keys(account.positions).length?<ul>{Object.values(account.positions).map(p=><Position key={p.symbol} p={p} price={prices[p.symbol]??p.avg} onClose={s=>setSession({...session,account:close(account,s,prices[s],now)})} onProtect={(s,x)=>setSession({...session,account:protect(account,s,x)})}/>)}</ul>:<p className="rp-none">Nothing open.</p>}</section>}
    {account.orders.length>0&&<section><h3>Waiting orders</h3><ul>{account.orders.map(o=><li className="rp-line" key={o.id}><span>{o.side} {o.qty} {o.symbol} · {o.order} {num(o.price)}</span><button type="button" aria-label="Cancel order" onClick={()=>setSession({...session,account:cancel(account,o.id)})}><Icon name="close" size={11}/></button></li>)}</ul></section>}
    {account.trades.length>0&&<section><h3>Trades</h3><ul>{account.trades.toReversed().map(t=><li className="rp-line" key={t.id}><span><b>{t.side==='long'?'Long':'Short'} {t.qty} {t.symbol}</b><small>{clock(t.opened)} {num(t.entry)} → {clock(t.closed)} {num(t.exit)} · {t.why}</small></span><em className={tone(t.net)}>{signed(t.net)}</em></li>)}</ul></section>}
   </aside>
  </div>
 </div>;
}
