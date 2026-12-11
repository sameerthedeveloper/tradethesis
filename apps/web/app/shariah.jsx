'use client';
// The Shariah screener: reachable from every section. The index list decides what the app shows;
// the AI screen is a second opinion with its working laid out.
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {LIST,SYMBOLS,isShariah} from '@tradethesis/core/shariah.mjs';
import {LIMITS} from '@tradethesis/core/screen.mjs';
import Icon from './icons';
import './shariah.css';

export const openScreener=symbol=>window.dispatchEvent(new CustomEvent('screener',{detail:symbol??''}));
const Star=()=><svg className="shx-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1l3.2 3.3h4.5v4.5L23 12l-3.3 3.2v4.5h-4.5L12 23l-3.2-3.3H4.3v-4.5L1 12l3.3-3.2V4.3h4.5z"/></svg>;
// The seal beside a stock name. Click it to screen that stock.
export function Halal({symbol,small}){
 if(!symbol)return null;
 const ok=isShariah(symbol);
 return <button type="button" className={'shx-seal '+(ok?'ok':'no')+(small?' small':'')} onClick={e=>{e.stopPropagation();openScreener(symbol);}} title={ok?symbol+' is on the Shariah list. Click to screen it.':symbol+' is not on the Shariah list'}><Star/>{!small&&(ok?'Shariah':'Not Shariah')}</button>;
}

const store=()=>{try{return JSON.parse(localStorage.getItem('algo-screen'))??{};}catch{return {};}};
const words={pass:['Passes','Every check is inside its limit.'],fail:['Fails','At least one check is over its limit.'],unclear:['Cannot tell','Some figures or sources were missing.']};
const marks={pass:'✓',fail:'✕',unknown:'?'};

function Report({r}){
 const listed=isShariah(r.symbol),[title,line]=words[r.verdict];
 return <article className="shx-report">
  <div className={'shx-result '+r.verdict}><small>AI screen</small><b>{title}</b><span>{line}</span></div>
  {listed&&r.verdict==='fail'&&<p className="shx-clash">The index lists this stock but the AI screen fails it. Check the sources before relying on either.</p>}
  {!listed&&r.verdict==='pass'&&<p className="shx-clash">The AI screen passes it, but it is not on the index list, so the app keeps it hidden.</p>}
  <div className={'shx-check '+r.business.status}><i>{marks[r.business.status]}</i><div><b>What it does</b><p>{r.business.activity||'Not found.'} {r.business.why}</p></div></div>
  {r.checks.map(c=><div className={'shx-check '+c.status} key={c.id}><i>{marks[c.status]}</i><div>
   <b>{c.label}</b>
   <p><strong>{c.value==null?'Not found':c.value+'%'}</strong> limit under {c.limit}%</p>
   {c.value!=null&&<div className="shx-bar"><span style={{width:Math.min(100,c.value/(c.limit*2)*100)+'%'}}/><u/></div>}
  </div></div>)}
  {r.sources.length>0&&<ul className="shx-sources">{r.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a></li>)}</ul>}
  <p className="shx-fine">{r.by} · {new Date(r.at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}{r.period&&' · figures: '+r.period}. AI can misread figures. This is not a religious ruling.</p>
 </article>;
}

export default function Screener({ai,onLive,onChart}){
 const dialog=useRef(null),[query,setQuery]=useState(''),[picked,setPicked]=useState(''),[done,setDone]=useState({}),[busy,setBusy]=useState(''),[failed,setFailed]=useState({}),[mounted,setMounted]=useState(false);
 useEffect(()=>setMounted(true),[]);
 const show=symbol=>{setDone(store());setQuery(symbol);setPicked(symbol);if(!dialog.current.open)dialog.current.showModal();};
 useEffect(()=>{const on=e=>show(e.detail);window.addEventListener('screener',on);return()=>window.removeEventListener('screener',on);},[]);
 async function screen(symbol){
  if(busy)return;setBusy(symbol);setFailed(f=>({...f,[symbol]:''}));
  try{
   const res=await fetch('/api/shariah',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol})}),d=await res.json();
   if(!res.ok)throw Error(d.error);
   const next={...store(),[symbol]:d};try{localStorage.setItem('algo-screen',JSON.stringify(next));}catch{}setDone(next);
  }catch(e){setFailed(f=>({...f,[symbol]:e.message}));}
  finally{setBusy('');}
 }
 const q=query.trim().toUpperCase(),matches=SYMBOLS.filter(s=>!q||s.includes(q)).sort();
 const go=where=>{dialog.current.close();where(picked);};
 const report=done[picked];
 return <>
  <button type="button" className="shx-open" onClick={()=>show('')}><Star/><span>Shariah screener</span></button>
  {mounted&&createPortal(<dialog ref={dialog} className="shx" aria-label="Shariah screener" onClick={e=>e.target===dialog.current&&dialog.current.close()}>
   <div className="shx-sheet">
    <header><Star/><div><h2>Shariah screener</h2><p>{SYMBOLS.length} stocks shown in this app · {LIST.name}</p></div><button type="button" aria-label="Close" onClick={()=>dialog.current.close()}><Icon name="close" size={15}/></button></header>
    <form onSubmit={e=>{e.preventDefault();if(q)setPicked(matches.includes(q)?q:matches[0]??q);}}>
     <input aria-label="Check a stock" placeholder="Type any NSE symbol…" value={query} maxLength={20} onChange={e=>{setQuery(e.target.value.toUpperCase());setPicked('');}} autoFocus/>
     <button disabled={!q}>Check</button>
    </form>
    <div className="shx-body">
     {picked?<section>
      <div className="shx-name"><h3>{picked}</h3><Halal symbol={picked}/></div>
      <p className="shx-fine">{isShariah(picked)?'A member of '+LIST.name+'.':'Not a member of '+LIST.name+', so the app does not show it.'}</p>
      <div className="shx-actions">
       <button type="button" className="solid" onClick={()=>screen(picked)} disabled={!!busy||!ai}><Icon name="sparkle" size={14}/>{busy===picked?'Screening…':report?'Screen again':'Screen with AI'}</button>
       {isShariah(picked)&&<><button type="button" onClick={()=>go(onLive)}><Icon name="live" size={14}/>Live desk</button><button type="button" onClick={()=>go(onChart)}><Icon name="chart" size={14}/>Chart</button></>}
       <button type="button" onClick={()=>{setPicked('');setQuery('');}}>All stocks</button>
      </div>
      {!ai&&<p className="shx-fine">Turn on Claude in Settings to use the AI screen.</p>}
      {failed[picked]&&<p className="shx-clash" role="alert">{failed[picked]}</p>}
      {busy===picked?<p className="shx-wait" role="status">Searching filings for {picked}: business, debt, cash, interest income. About a minute.</p>:report?<Report r={report}/>:<p className="shx-rules">The AI looks up the company’s business and accounts, then four checks are applied: no prohibited business, debt under {LIMITS.debt}% of market value, interest-earning cash under {LIMITS.deposits}%, impure income under {LIMITS.impure}% of income.</p>}
     </section>:<>
      {matches.length?<ul className="shx-list">{matches.map(s=><li key={s}><button type="button" onClick={()=>{setPicked(s);setQuery(s);}}>{s}{done[s]&&<i className={done[s].verdict} title={'AI screen: '+words[done[s].verdict][0]}/>}</button></li>)}</ul>
      :<div className="shx-none"><p><b>{q}</b> is not on the Shariah list.</p><button type="button" onClick={()=>setPicked(q)}>Screen it with AI</button></div>}
     </>}
    </div>
    <footer>List: <a href={LIST.url} target="_blank" rel="noreferrer noopener">{LIST.from}</a>, {LIST.asOf}. Membership changes monthly.</footer>
   </div>
  </dialog>,document.body)}
 </>;
}
