'use client';
// The live desk: the market on the left, the AI's column on the right. Its price levels are drawn on the live chart.
import {useEffect,useMemo,useRef,useState} from 'react';
import {PriceChart} from './charts';
import Icon from './icons';
import Notes from './notes';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
import {addTick,lastSession,mergeBars} from '@tradethesis/core/live.mjs';
import CandleTape from './candletape';
import {useKept} from './livestore';
import './live.css';

const NONE={},EMPTY=[];
const num=n=>n==null?'—':Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const compact=n=>n==null?'—':Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:2}).format(n);
const pct=n=>n==null?'':(n>=0?'▲ ':'▼ ')+Math.abs(n).toFixed(2)+'%';
const tone=n=>n==null?'':n<0?'down':'up';
const clock=t=>new Date(t).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour12:false});
async function get(url,options){const r=await fetch(url,options),d=await r.json();if(!r.ok)throw Error(d.error||'Request failed.');return d;}
const quoteOf=symbol=>get('/api/live?symbol='+encodeURIComponent(symbol));
function saved(){try{return JSON.parse(localStorage.getItem('algo-chart'))??{};}catch{return {};}}

// The watchlist as a ticker tape. One request at a time, to stay inside Groww's rate limit.
function Tape({list,current,live,onPick}){
 const [prices,setPrices]=useState({}),joined=list.join();
 useEffect(()=>{
  let on=true,timer,i=0,first=true;const symbols=joined.split(',');
  const next=async()=>{
   const s=symbols[i++%symbols.length];
   if(!document.hidden)try{const d=await quoteOf(s);if(on)setPrices(p=>({...p,[s]:d.quote}));}catch{}
   if(i>=symbols.length)first=false;
   if(on)timer=setTimeout(next,first?400:3000);
  };
  next();return()=>{on=false;clearTimeout(timer);};
 },[joined]);
 return <nav className="ltape" aria-label="Watchlist">{list.map(s=>{const q=s===current&&live?live:prices[s];return <button key={s} aria-current={s===current} onClick={()=>onPick(s)}><b>{s}</b><span>{num(q?.price)}</span><em className={tone(q?.changePct)}>{pct(q?.changePct)}</em></button>;})}</nav>;
}

// The big price. It flashes green or red for a moment each time it moves.
function Price({value}){
 const before=useRef(value),[flash,setFlash]=useState({way:'',n:0});
 useEffect(()=>{
  if(value!=null&&before.current!=null&&value!==before.current){const way=value>before.current?'up':'down';setFlash(f=>({way,n:f.n+1}));}
  before.current=value;
 },[value]);
 return <p key={flash.n} className={'price '+flash.way}><span>₹</span>{num(value)}</p>;
}

// Where the price sits between a low and a high.
function Range({label,low,high,value,mark}){
 if(low==null||high==null||high<=low)return null;
 const place=v=>Math.min(100,Math.max(0,(v-low)/(high-low)*100))+'%';
 return <div className="gauge"><span>{label}</span><b>{num(low)}</b><div>{mark!=null&&<u style={{left:place(mark)}} title={'Open '+num(mark)}/>}<i style={{left:place(value)}}/></div><b>{num(high)}</b></div>;
}

const steps=['Pulling a year of candles','Reading today’s session','Collecting headlines','Writing the read'];
function Writing({symbol}){
 const [step,setStep]=useState(0);
 // Timed, not reported by the server: an honest guide to the order things happen in.
 useEffect(()=>{const t=setInterval(()=>setStep(s=>Math.min(s+1,steps.length-1)),2200);return()=>clearInterval(t);},[]);
 return <div className="writing" role="status"><p>{steps[step]} for {symbol}…</p>{[96,88,92,64,0,80,90,52].map((w,i)=><i key={i} style={{width:w+'%','--i':i}}/>)}</div>;
}

function Read({read,price}){
 const moved=price?(price/read.price-1)*100:0;
 return <article className="read" key={read.at}>
  <p className={'stance '+read.stance}>{read.stance}<small>{read.confidence} confidence</small></p>
  <h3>{read.headline}</h3>
  {read.answer&&<blockquote><b>{read.question}</b>{read.answer}</blockquote>}
  <p className="gist">{read.summary}</p>
  <ul className="evidence">{read.signals.map((s,i)=><li key={i} className={s.sentiment} style={{'--i':i}}><b>{s.title}</b><span>{s.why}</span></li>)}</ul>
  {(read.support||read.resistance)&&<dl className="levels"><div><dt>Support</dt><dd>{read.support?'₹'+num(read.support):'—'}</dd></div><div><dt>Resistance</dt><dd>{read.resistance?'₹'+num(read.resistance):'—'}</dd></div></dl>}
  {read.risks.length>0&&<><h4>Risks</h4><ul className="risks">{read.risks.map((r,i)=><li key={i}>{r}</li>)}</ul></>}
  {read.watch&&<><h4>What would change this</h4><p className="watchfor">{read.watch}</p></>}
  {read.headlines.length>0&&<><h4>Headlines it saw</h4><ul className="sources">{read.headlines.map(n=><li key={n.link}><a href={n.link} target="_blank" rel="noreferrer noopener">{n.title}</a><small>{n.source}</small></li>)}</ul></>}
  <Notes slugs={read.notes} about={read.signals.map(s=>s.title).join(' ')} max={4}/>
  <p className="byline">{read.by} · {clock(read.at)} IST at ₹{num(read.price)}{Math.abs(moved)>=.5&&<> · price has moved {moved>0?'+':'−'}{Math.abs(moved).toFixed(1)}% since</>}{read.simulated&&' · synthetic data'}<br/>A reading of past data, not advice. It can be wrong.</p>
 </article>;
}

// The newest candle's eleven-skill verdict, up where it can be seen without scrolling.
function Verdict({symbol}){
 const [scores]=useKept('scores:'+symbol,NONE);
 const time=Math.max(0,...Object.keys(scores).filter(t=>scores[t].skills).map(Number));
 if(!time)return <div className="ld-verdict pending"><span>Judging the last candle with 11 skills…</span></div>;
 const {skills,score}=scores[time];
 // The strongest reason on the other side of the headline is the thing worth knowing.
 const against=skills.find(s=>s.sentiment===(score.tone==='bad'?'positive':'negative'));
 return <button type="button" className={'ld-verdict '+score.tone} onClick={e=>e.currentTarget.closest('.market-side').querySelector('.candles')?.scrollIntoView({behavior:'smooth'})}>
  <span><small>Candle {new Date(time*1000).toISOString().slice(11,16)}</small><b>{score.label}</b></span>
  <span className="cells">{skills.map(s=><i key={s.id} className={s.sentiment} title={s.label+': '+s.title}><Icon name={s.id} size={12}/></i>)}</span>
  <span className="but">{against?<><small>{score.tone==='bad'?'In its favour':'Watch out'}</small>{against.label}: {against.title}</>:<><small>{score.up} for, {score.down} against</small>See every candle ↓</>}</span>
 </button>;
}

const asks=['Why is it moving today?','Is the trend weakening?','How risky is it right now?'];
// Stays mounted while you use other sections; `active` says whether it is on screen.
export default function LiveDesk({ai,onChart,active}){
 const [list,setList]=useKept('list',EMPTY),[symbol,setSymbol]=useKept('symbol',''),[reads,setReads]=useKept('reads',NONE),[live,setLive]=useState(null),[bars,setBars]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[failed,setFailed]=useState({}),[question,setQuestion]=useState(''),[add,setAdd]=useState('');
 // Coming back to the desk picks up stocks added to the Superchart watchlist meanwhile.
 useEffect(()=>{
  if(!active)return;
  const chart=saved(),first=chart.symbol||getPrefs().symbol;
  setList(l=>[...new Set([...(l.length?l:[first]),...(chart.watch??['TCS','INFY','HINDUNILVR','SUNPHARMA'])])].slice(0,10));
  setSymbol(s=>s||first);
 },[active,setList,setSymbol]);
 // Price every 3 seconds, candles every minute. Nothing is fetched while the tab is hidden.
 useEffect(()=>{
  if(!symbol)return;
  let on=true,timer;setLive(null);setBars(null);setError('');
  const candles=()=>get('/api/candles?tf=5m&symbol='+encodeURIComponent(symbol)).then(d=>on&&setBars(b=>mergeBars(b,lastSession(d.bars)))).catch(e=>on&&setError(e.message));
  const tick=async()=>{
   if(!document.hidden)try{const d=await quoteOf(symbol);if(on){setLive(d);setError('');setBars(b=>b&&addTick(b,d.quote));}}catch(e){if(on)setError(e.message);}
   if(on)timer=setTimeout(tick,3000);
  };
  candles();tick();const slow=setInterval(()=>!document.hidden&&candles(),60000);
  return()=>{on=false;clearTimeout(timer);clearInterval(slow);};
 },[symbol]);
 const q=live?.symbol===symbol?live.quote:null,read=reads[symbol];
 const levels=useMemo(()=>[read?.resistance&&{price:read.resistance,title:'Resistance',color:'#a8433a',dashed:true},read?.support&&{price:read.support,title:'Support',color:'#1a7a50',dashed:true}].filter(Boolean),[read]);
 async function analyse(ask=''){
  if(busy)return;
  const s=symbol;setBusy(s);setFailed(f=>({...f,[s]:''}));
  try{const d=await get('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol:s,question:ask,terse:getPrefs().terse})});setReads(r=>({...r,[s]:d}));setQuestion('');}
  catch(e){setFailed(f=>({...f,[s]:e.message}));}
  finally{setBusy('');}
 }
 const pick=s=>{setSymbol(s);setQuestion('');};
 const addSymbol=e=>{e.preventDefault();const s=add.trim().toUpperCase();if(!s)return;setList(l=>[s,...l.filter(x=>x!==s)].slice(0,10));pick(s);setAdd('');};
 if(!symbol)return null;
 const status=!q?'Connecting':q.simulated?'Simulated':live.open?'Live':'Market closed';
 return <div className="ld">
  <div className="ltape-row"><Tape list={list} current={symbol} live={q} onPick={pick}/><form onSubmit={addSymbol}><input aria-label="Add a symbol" placeholder="+ Symbol" value={add} onChange={e=>setAdd(e.target.value)}/></form></div>
  <div className="ld-body">
   <section className="market-side" aria-label={symbol+' price'}>
    <header className="quote">
     <div className="who"><h2>{symbol}</h2><p>{live?.symbol===symbol&&live.name!==symbol?live.name+' · ':''}NSE</p><span className={'beat '+status.split(' ')[0].toLowerCase()}><i/>{status}{q&&<time>{clock(q.received)}</time>}</span></div>
     <div className="quote-price"><Price key={'price-'+symbol} value={q?.price}/><p className={'move '+tone(q?.changePct)}>{q?.change!=null?<>{q.change>=0?'+':'−'}{num(Math.abs(q.change))} <span>{pct(q.changePct)}</span> <small>today</small></>:' '}</p></div>
    </header>
    {error&&<p className="ld-error" role="alert">{error}</p>}
    <div className="stats">
     <div className="gauges">{q&&<><Range label="Day" low={q.low} high={q.high} value={q.price} mark={q.open}/><Range label="52 weeks" low={q.low52} high={q.high52} value={q.price}/></>}</div>
     <dl className="figures">{[['Open',num(q?.open)],['Prev. close',num(q?.prevClose)],['Volume',compact(q?.volume)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
    <Verdict key={'verdict-'+symbol} symbol={symbol}/>
    <div className="session"><div><h4>Latest session · 5 min</h4><button type="button" onClick={()=>onChart(symbol)}><Icon name="expand" size={13}/>Superchart</button></div>
     {bars?.length?<PriceChart key={symbol} candles={bars} levels={levels} intraday height={280} label={symbol+' five-minute candles'}/>:<p className="ld-wait">{error?'No candles to show.':'Loading candles…'}</p>}
    </div>
    <Notes label="Reading candles" slugs={['japanese-candlesticks','candlestick-volume-and-measured-moves','support-and-resistance']}/>
    {bars?.length>1&&q&&<CandleTape key={'candles-'+symbol} symbol={symbol} bars={bars} simulated={!!q.simulated} ai={ai}/>}
    {q?.simulated&&<p className="demo-note">Demo mode: these prices are made up. Add Groww keys for real ones.</p>}
   </section>
   <aside className="column" aria-label="AI analysis">
    <header><span><Icon name="sparkle" size={16}/></span><h2>The desk’s read</h2>{read&&busy!==symbol&&<button type="button" onClick={()=>analyse()} disabled={!!busy||!ai}><Icon name="retry" size={13}/>Refresh</button>}</header>
    <div className="column-body">
     {failed[symbol]&&<p className="ld-error" role="alert">{failed[symbol]}</p>}
     {busy===symbol?<Writing symbol={symbol}/>:read?<Read read={read} price={q?.price}/>:<div className="invite">
      <p>Claude reads <b>{symbol}</b>’s price, trend, volume and this week’s headlines, then says what it sees.</p>
      <button type="button" onClick={()=>analyse()} disabled={!!busy||!ai}>Analyse {symbol}<Icon name="external" size={15}/></button>
      {!ai&&<small>Turn on Claude in Settings. Claude Code must be installed and signed in.</small>}
     </div>}
    </div>
    <form className="askbar" onSubmit={e=>{e.preventDefault();if(question.trim())analyse(question.trim());}}>
     <div>{asks.map(a=><button type="button" key={a} onClick={()=>analyse(a)} disabled={!!busy||!ai}>{a}</button>)}</div>
     <label><input aria-label={'Ask about '+symbol} placeholder={'Ask about '+symbol+'…'} maxLength={300} value={question} onChange={e=>setQuestion(e.target.value)} disabled={!ai}/><button aria-label="Ask" disabled={!!busy||!ai||!question.trim()}><Icon name="send" size={14}/></button></label>
    </form>
   </aside>
  </div>
 </div>;
}
