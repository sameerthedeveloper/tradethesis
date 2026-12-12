'use client';
import {useEffect,useState} from 'react';
import {getPrefs,savePrefs,factory} from '@tradethesis/core/prefs.mjs';
import {getMine} from '@tradethesis/core/mine.mjs';
import Icon from './icons';
import {setTheme,useTheme} from './theming';
const money=n=>'₹'+Number(n).toLocaleString('en-IN');
const drawingKeys=()=>Object.keys(localStorage).filter(k=>k.startsWith('algo-draw:'));

const compact=n=>Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:1}).format(n);
// What each feature has used, measured from Claude's own count.
function Meter(){
 const [data,setData]=useState(null);
 const load=(method='GET')=>fetch('/api/usage',{method}).then(r=>r.ok?r.json():null).then(d=>d&&setData(d)).catch(()=>{});
 useEffect(()=>{load();},[]);
 if(!data)return <div className="set-row"><p>Reading usage…</p></div>;
 const t=data.total,kinds=Object.entries(data.kinds).sort((a,b)=>(b[1].input+b[1].output)-(a[1].input+a[1].output));
 const most=Math.max(1,...kinds.map(([,k])=>k.input+k.output));
 return <div className="meterbox">
  <dl className="totals"><div><dt>Tokens used</dt><dd>{compact(t.input+t.output)}</dd><small>{compact(t.input)} in · {compact(t.output)} out</small></div><div><dt>Saved by memory</dt><dd className="profit">{compact(t.savedTokens)}</dd><small>{t.cached} answer{t.cached===1?'':'s'} reused (estimate)</small></div><div><dt>List price</dt><dd>${t.cost.toFixed(2)}</dd><small>{t.calls} call{t.calls===1?'':'s'}. Not a bill on a Claude plan.</small></div></dl>
  {!kinds.length&&<p className="sk-fine">Nothing yet. Use any skill, then come back.</p>}
  {kinds.map(([name,k])=><div className="use" key={name}><span>{name}<small>{k.calls} call{k.calls===1?'':'s'}{k.calls?' · '+compact(Math.round((k.input+k.output)/k.calls))+' each':''}{k.cached?' · '+k.cached+' reused':''}</small></span><b>{compact(k.input+k.output)}</b><div title={compact(k.input)+' in, '+compact(k.output)+' out'}><i style={{width:100*k.input/most+'%'}}/><i className="out" style={{width:100*k.output/most+'%'}}/></div></div>)}
  {kinds.length>0&&<div className="use-foot"><span><i/>sent</span><span><i className="out"/>written back</span><button type="button" onClick={()=>load()}>Refresh</button><button type="button" onClick={()=>window.confirm('Reset the usage counters to zero?')&&load('DELETE')}>Reset counters</button></div>}
 </div>;
}
function Section({number,title,about,children}){
 return <section className="set-section"><header><span>{number}</span><h2>{title}</h2><p>{about}</p></header><div className="set-rows">{children}</div></section>;
}
function Row({label,help,children}){
 return <div className="set-row"><div><b>{label}</b>{help&&<p>{help}</p>}</div><div className="set-control">{children}</div></div>;
}
const Status=({on,yes,no})=><span className={'status '+(on?'on':'')}><i/>{on?yes:no}</span>;
function Choice({label,value,options,onChange}){
 return <div className="set-choice" role="group" aria-label={label}>{options.map(([v,text,off])=><button key={v} type="button" disabled={off} aria-pressed={value===v} onClick={()=>onChange(v)}>{text}</button>)}</div>;
}
// A text box that only saves when you leave it, so half-typed values are not "corrected" under your fingers.
function Draft({value,onSave,...props}){
 const [text,setText]=useState(String(value));
 useEffect(()=>setText(String(value)),[value]);
 return <input {...props} value={text} onChange={e=>setText(e.target.value)} onBlur={()=>setText(String(onSave(text)))} onKeyDown={e=>e.key==='Enter'&&e.currentTarget.blur()}/>;
}

export default function Settings({config,connected,connecting,onConnect,onChange,counts,onClearChats,onClearPrompts,onAi}){
 const [prefs,setPrefs]=useState(getPrefs),[saved,setSaved]=useState(false),[data,setData]=useState({mine:0,drawings:0});
 const theme=useTheme();
 const refresh=()=>setData({mine:getMine().length,drawings:drawingKeys().length});
 useEffect(refresh,[]);
 useEffect(()=>{if(!saved)return;const t=setTimeout(()=>setSaved(false),1600);return()=>clearTimeout(t);},[saved]);
 const ai=config?.ai,[aiError,setAiError]=useState('');
 const pickAi=async provider=>{
  setAiError('');
  const r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider})}),d=await r.json();
  if(r.ok){onAi(d);setSaved(true);}else setAiError(d.error);
 };
 const set=patch=>{const next=savePrefs(patch);setPrefs(next);setSaved(true);onChange(next);return next;};
 const confirmThen=(question,action)=>()=>{if(window.confirm(question)){action();refresh();}};
 const backup=()=>{
  const all=Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('algo-')).map(k=>[k,localStorage.getItem(k)]));
  const url=URL.createObjectURL(new Blob([JSON.stringify(all,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='tradethesis-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const erase=(label,count,action,what)=><Row label={label} help={count?count+' saved in this browser.':'Nothing saved.'}><button type="button" className="danger" disabled={!count} onClick={confirmThen(`Delete ${what}? This cannot be undone.`,action)}><Icon name="trash" size={14}/>Delete</button></Row>;
 return <div className="settings-page">
  <div className="set-title"><h1>Settings</h1><span className={'saved-note '+(saved?'show':'')} role="status"><Icon name="check" size={13}/>{saved?'Saved':''}</span></div>

  <Section number="01" title="Your defaults" about="Used to pre-fill forms, the chart and strategy tests.">
   <Row label="Capital" help="Paper money for tickets and backtests.">
    <label className="set-money">₹<Draft type="number" min="100" aria-label="Default capital in rupees" value={prefs.capital} onSave={v=>set({capital:v}).capital}/></label>
    <div className="chips">{[10000,25000,50000,100000].map(v=><button type="button" key={v} aria-pressed={prefs.capital===v} onClick={()=>set({capital:v})}>{money(v)}</button>)}</div>
   </Row>
   <Row label="Appearance" help="System follows your computer."><Choice label="Appearance" value={theme} onChange={t=>{setTheme(t);setSaved(true);}} options={[['system','System'],['light','Light'],['dark','Dark']]}/></Row>
   <Row label="Favourite stock" help="NSE symbol shown first."><Draft className="set-symbol" aria-label="Favourite stock symbol" maxLength={20} value={prefs.symbol} onSave={v=>set({symbol:v}).symbol}/></Row>
   <Row label="Trading style" help="What the strategy screens open with."><Choice label="Trading style" value={prefs.style} onChange={style=>set({style})} options={[['1D','Daily'],['5m','Intraday 5m'],['15m','15m'],['30m','30m']]}/></Row>
  </Section>

  <Section number="02" title="Data and AI" about="Where prices come from, and which AI reads your messages.">
   <Row label="Price data" help="Demo data is made up and works without an account."><Choice label="Price data" value={prefs.source} onChange={source=>set({source})} options={[['auto','Automatic'],['groww','Groww',!config?.groww],['demo','Demo']]}/></Row>
   <Row label="AI assistant" help={aiError||'Uses your own sign-in. Claude Code needs `claude`; ChatGPT needs OpenAI’s `codex`, signed in with `codex login`.'}>
    <Choice label="AI assistant" value={ai?.chosen??'auto'} onChange={pickAi} options={[['auto','Automatic'],['claude','Claude Code',!ai?.found.claude],['codex','ChatGPT',!ai?.found.codex],['off','Off']]}/>
   </Row>
   <Row label="Use AI in chat" help="Understands free-text questions and explains results. Your messages, recent chat and related Second brain notes are sent to the AI you picked, including from the Live desk and options desk. News sentiment and web research use it whenever it is on.">
    <Status on={!!ai?.active} yes={ai?.active==='codex'?'ChatGPT':'Claude Code'} no={ai?.chosen==='off'?'Off':'Not found'}/>
    <label className="switch"><input type="checkbox" role="switch" checked={prefs.useClaude&&!!config?.claude} disabled={!config?.claude} onChange={e=>set({useClaude:e.target.checked})}/><span/>{prefs.useClaude&&config?.claude?'On':'Off'}</label>
   </Row>
  </Section>

  <Section number="03" title="Token usage" about="How much the AI reads and writes for you, and how to spend less.">
   <Row label="Caveman mode" help="Shorter replies, less thinking on simple jobs, shorter chat history sent. Numbers and facts stay exact."><label className="switch"><input type="checkbox" role="switch" checked={prefs.terse} onChange={e=>set({terse:e.target.checked})}/><span/>{prefs.terse?'On':'Off'}</label></Row>
   <Meter/>
  </Section>

  <Section number="04" title="Connections" about="Keys stay on your computer. This page never shows them.">
   <Row label="Groww API" help={config?.groww?'Prices and candles are available.':'Add GROWW_TOTP_TOKEN and GROWW_TOTP_SECRET to .env.local, then restart the app.'}><Status on={!!config?.groww} yes="Configured" no="Not configured"/></Row>
   {config?.mcp!==false&&<Row label="Groww MCP" help="Optional sign-in through your browser."><Status on={connected} yes="Connected" no="Not connected"/><button type="button" disabled={connecting} onClick={onConnect}>{connecting?'Opening…':connected?'Disconnect':'Connect'}</button></Row>}
   <Row label="Account" help={config?.user?'Signed in as '+config.user+'.':'No login on this computer. Set the AUTH variables to require one.'}>{config?.user?<button type="button" onClick={async()=>{await fetch('/api/logout',{method:'POST'});location.assign('/');}}>Sign out</button>:<Status on={false} no="Local only"/>}</Row>
   <Row label="Real orders" help="This app is for practice. It cannot buy or sell anything."><Status on={false} no="Always off"/></Row>
  </Section>

  <Section number="05" title="Your data" about="Saved in a database file where the app runs, with a working copy in this browser.">
   <Row label="Backup" help="Download chats, strategies, drawings and settings as one file."><button type="button" onClick={backup}><Icon name="download" size={14}/>Download backup</button></Row>
   {erase('Chat history',counts.chats,onClearChats,'all chats')}
   {erase('Saved prompts',counts.prompts,onClearPrompts,'all saved prompts')}
   {erase('My library',data.mine,()=>localStorage.removeItem('algo-mine'),'every strategy in My library')}
   {erase('Chart drawings',data.drawings,()=>drawingKeys().forEach(k=>localStorage.removeItem(k)),'drawings on every stock')}
   <Row label="Reset settings" help="Back to the starting defaults. Your data is kept."><button type="button" onClick={()=>set(factory)}>Reset</button></Row>
  </Section>
 </div>;
}
