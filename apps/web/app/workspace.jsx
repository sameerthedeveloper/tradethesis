'use client';
import {Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {PriceChart} from './charts';
import {SkillBar,SkillResult} from './skill-cards';
import Library from './library';
import SuperChart from './superchart';
import {ThemeToggle} from './theming';
import Settings from './settings';
import Dashboard from './dashboard';
import LiveDesk from './livedesk';
import {watchLive} from './livestore';
import ReplayDesk from './replay';
import {chatTitle} from '@tradethesis/core/title.mjs';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
import ParamPrompt from './param-prompt';
import Welcome,{MarketClock} from './welcome';
import {forms,needsParams} from '@tradethesis/core/params.mjs';
import Icon from './icons';
import Notes,{NotesProvider} from './notes';
import Builder from './builder';
import Brain from './brain';
import Screener from './shariah';
import {saveMine} from '@tradethesis/core/mine.mjs';
import Composer from './composer';
import Markdown,{Copy} from './markdown';
const fmt=n=>Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const rup=n=>'₹'+fmt(n);
const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
async function api(path,data){const r=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:undefined);const x=await r.json();if(!r.ok)throw Error(x.error||'Request failed.');return x;}
function Replay({rows}){
 const [cursor,setCursor]=useState(0),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1);
 useEffect(()=>{if(!playing)return;const id=setInterval(()=>setCursor(i=>Math.min(i+1,rows.length-1)),420/speed);return()=>clearInterval(id);},[playing,rows.length,speed]);
 useEffect(()=>{if(cursor===rows.length-1)setPlaying(false);},[cursor,rows.length]);
 // IST wall-clock time is passed as if it were UTC so the axis reads in IST.
 const all=useMemo(()=>rows.map(r=>({time:Date.parse(r.timestamp+':00Z')/1000,open:r.open,high:r.high,low:r.low,close:r.close})),[rows]);
 const visible=useMemo(()=>all.slice(0,cursor+1),[all,cursor]),current=rows[cursor];
 return <section className="module"><div className="module-head"><span className="module-icon"><Icon name="clock"/></span><div><h3>Market replay</h3><p>{current.timestamp.slice(0,10)} · 5-minute candles · IST</p></div></div><div className="chart-meta"><b>{rup(current.close)}</b><span>{current.timestamp.slice(11)} IST</span></div><PriceChart candles={visible} length={all.length} intraday height={260} label="Historical candlesticks up to the selected time"/><input className="range" type="range" min={0} max={rows.length-1} value={cursor} onChange={e=>setCursor(Number(e.target.value))} aria-label="Replay timestamp"/><div className="replay-actions"><button className="small primary-soft" onClick={()=>{if(cursor===rows.length-1)setCursor(0);setPlaying(p=>!p);}}><Icon name={playing?'pause':'play'} size={15}/>{playing?'Pause':'Play'}</button><label>Speed <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option></select></label><span>{cursor+1} of {rows.length} bars</span></div></section>;
}
function Quiz(){
 const [answer,setAnswer]=useState(null);
 return <section className="module quiz"><span className="kicker">QUICK CHECK</span><h3>Which result uses dates that weren’t used to rank the strategies?</h3><div className="choices">{['Calibration','Holdout'].map(x=><button key={x} className={'small '+(x===answer?'primary-soft':'')} onClick={()=>setAnswer(x)}>{x}</button>)}</div>{answer&&<p role="status">{answer==='Holdout'?'Correct. The holdout is a later, separate period, not a forecast.':'Calibration does the ranking. Holdout is the separate check.'}</p>}</section>;
}
function Metric({data}){
 if(!data)return <span className="muted">No candles</span>;
 return <><strong className={data.net<0?'loss':'profit'}>{rup(data.net)}</strong><span>{data.trades} trades · {data.winRate===null?'—':fmt(data.winRate)+'% wins'}</span></>;
}
function DayTrades({data}){
 const best=data.results.find(r=>r.strategy===(data.leader??data.results[0].strategy));
 if(!best.holdout)return <p className="notice">No completed candles for {data.plan.day} in this window (holiday, or market data not in yet).</p>;
 return <><p className="subline"><b>{best.name}</b> on {data.plan.day}:{best.holdout.list.length?'':' no entry signal, so no trade.'}</p>{best.holdout.list.map(t=><p className="subline" key={t.entryTime}>Buy {t.quantity} at {rup(t.entry)} ({t.entryTime.slice(11)}), sell at {rup(t.exit)} ({t.exitTime.slice(11)}, {t.reason}). Net <span className={t.net<0?'loss':'profit'}>{rup(t.net)}</span></p>)}{data.leader&&best.calibration.net<=0&&<p className="notice">Even the best strategy lost money over the past 60 days. Sitting out is reasonable.</p>}</>;
}
function Result({data,connected}){
 const p=data.plan,[mcp,setMcp]=useState(null);const demo=data.source==='Synthetic demo';
 return <div className="modules">
  <section className="module"><div className="module-head"><span className="module-icon"><Icon name="chart"/></span><div><h3>{p.exchange}:{p.stock}</h3><p>{p.day?p.day+' (ranked on '+p.from+' → '+data.split+')':p.from+' → '+p.to}{p.start!==null?' · '+hhmm(p.start)+'–'+hhmm(p.end)+' IST':''}</p></div><span className="pill">{demo?'Synthetic data':'Groww'}</span></div>
  {p.period&&<p className="read-as"><q>{p.period}</q><span aria-label="was read as">→</span><time>{p.day??p.from}</time>{!p.day&&<><span>to</span><time>{p.to}</time></>}</p>}
  {demo&&<p className="notice">These candles are synthetic, not actual {p.stock} prices.</p>}
  <p className="subline">{p.quantity?fmt(p.quantity)+' shares per paper trade':rup(p.budget)+' simulated budget'} · {p.extractedBy}{data.snapshot?.price!=null?' · Latest API quote '+rup(data.snapshot.price):''}</p>
  <div className="table-wrap"><table><thead><tr><th>Strategy</th><th>{p.day?'Past 60 days':'Calibration'}</th><th>{p.day?p.day:'Holdout'}</th><th>{p.day?'Day drawdown':'Holdout drawdown'}</th></tr></thead><tbody>{data.results.map(r=><tr key={r.strategy}><th>{r.name}<span>{r.description}</span></th><td><Metric data={r.calibration}/></td><td><Metric data={r.holdout}/></td><td>{r.holdout?fmt(r.holdout.maxDrawdownPct)+'%':'—'}</td></tr>)}</tbody></table></div>
  {p.day&&<DayTrades data={data}/>}
  {data.commentary&&<p className="notice" style={{whiteSpace:'pre-wrap'}}><b>AI:</b> {data.commentary}</p>}
  {data.results.some(r=>r.calibration?.warnings.length||r.holdout?.warnings.length)&&<p className="notice">Some bars were missing. Affected trades closed at the last known price.</p>}
  <p className="subline">Calibration ends {data.split}. Holdout starts {data.checkFrom}. Fees and slippage are included.</p><p className="subline">{data.leader?'Calibration leader: '+data.results.find(r=>r.strategy===data.leader).name+'.':'Not enough calibration trades to rank a leader.'} Past results don’t predict returns.</p>
  {!demo&&connected&&<button className="small" onClick={async()=>{setMcp('Checking Groww…');try{const r=await api('/api/mcp',{action:'quote',symbol:p.stock.toUpperCase(),exchange:p.exchange});setMcp(r.summary||'No quote data returned.');}catch(e){setMcp(e.message);}}}>Check quote via MCP</button>}{mcp&&<pre className="mcp-result">{mcp}</pre>}
  <Notes about={data.results.map(r=>r.name+' '+r.description).join(' ')} slugs={['money-management']}/>
  </section>{data.replay.length>0&&<Replay rows={data.replay}/>}<Quiz/>
 </div>;
}
// What is worth reading next to each skill's answer.
const skillNotes={plan:['support-and-resistance','money-management','contrary-opinion'],nextday:['support-and-resistance','money-management','candlestick-convergence-trendlines'],trade:['position-sizing-formulas-and-drawdown-math','money-management'],size:['position-sizing-formulas-and-drawdown-math'],risk:['money-management'],odds:['money-management'],entry:['support-and-resistance','volume-and-open-interest'],exit:['money-management','trendlines'],scan:['flags-and-pennants','relative-strength-index','moving-averages'],analyst:['financial-ratios-and-valuation-metrics'],insiders:['contrary-opinion'],news:['contrary-opinion'],report:['financial-ratios-and-valuation-metrics','trend','money-management'],broker:['money-management'],alerts:['support-and-resistance','money-management']};
// A short text version of each reply, so follow-ups like "now try TCS" make sense to Claude.
function describe(e){
 if(e.type==='user'||e.type==='text')return e.value;
 if(e.type==='backtest')return 'Backtest '+JSON.stringify({stock:e.plan.stock,quantity:e.plan.quantity,budget:e.plan.budget,from:e.plan.day??e.plan.from,to:e.plan.to,results:e.results.map(r=>({name:r.name,past:r.calibration&&{net:Math.round(r.calibration.net),trades:r.calibration.trades},test:r.holdout&&{net:Math.round(r.holdout.net),trades:r.holdout.trades}}))});
 if(e.type==='skill'&&e.skill==='report')return 'Report '+e.symbol+': '+e.summary.map(s=>s.area+' - '+s.text).join(' ');
 if(e.type==='skill'&&(e.markdown||e.message||e.items))return e.skill+' '+(e.symbol??'')+': '+(e.markdown??e.message??e.items.map(n=>n.title).join('; '));
 if(e.type==='skill'&&(e.skill==='nextday'||e.skill==='plan'))return 'Next-session plan '+JSON.stringify({symbol:e.symbol,verdict:e.stance?.label,news:e.newsMood?.label,for:e.nextDate,after:e.session,close:e.day.close,resistances:e.resistances.map(x=>x.price),supports:e.supports.map(x=>x.price),plans:e.plans.map(p=>({kind:p.kind,entry:p.entry,stop:p.stop,target:p.target,shares:p.size.qty}))});
 if(e.type==='skill')return 'Skill '+JSON.stringify({skill:e.skill,symbol:e.symbol,date:e.date,capital:e.capital,entry:e.entry?.status,plan:e.plan,shares:e.size?.qty,odds:e.odds?.verdict,rows:e.rows?.map(r=>({symbol:r.symbol,hits:r.hits}))});
 if(e.type==='clarify')return 'Asked: '+e.questions.join(' ');
 if(e.type==='strategy')return 'Built strategy '+e.spec.name;
 return e.value||'';
}
const dayLabel=t=>{const days=Math.floor((new Date().setHours(0,0,0,0)-new Date(t).setHours(0,0,0,0))/86400000);return days<=0?'Today':days===1?'Yesterday':days<7?'Previous 7 days':'Older';};
// Replay candles are the bulk of a chat; if the browser store is full, drop them and then the oldest chats.
function store(chats){
 for(const data of [chats,chats.map((c,i)=>i<5?c:{...c,entries:c.entries.map(e=>e.replay?{...e,replay:[]}:e)}),chats.slice(0,15).map(c=>({...c,entries:c.entries.map(e=>e.replay?{...e,replay:[]}:e)}))]){
  try{localStorage.setItem('algo-chats',JSON.stringify(data));return;}catch{}
 }
}
// What the server is doing right now, with the finished steps above it.
function Progress({steps}){
 const [seconds,setSeconds]=useState(0);
 useEffect(()=>{const t=setInterval(()=>setSeconds(s=>s+1),1000);return ()=>clearInterval(t);},[]);
 const list=steps.length?steps:['Sending your request'];
 return <div className="progress" role="status"><ol>{list.map((s,i)=><li key={i} className={i===list.length-1?'current':'done'}>{i===list.length-1?<i/>:<Icon name="check" size={13}/>}<span>{s}</span></li>)}</ol><small>{seconds}s</small></div>;
}
// Reads the step-by-step reply; older plain JSON errors still work.
async function readSteps(response,onStep){
 if(!response.headers.get('content-type')?.includes('ndjson'))return {ok:response.ok,data:await response.json()};
 const reader=response.body.getReader(),decoder=new TextDecoder();let text='';
 for(;;){
  const {value,done}=await reader.read();
  text+=decoder.decode(value,{stream:!done});
  const lines=text.split('\n');text=lines.pop();
  for(const line of lines){const m=JSON.parse(line);if(m.step)onStep(m.step);else return {ok:m.ok,data:m.result};}
  if(done)throw Error('The connection closed before an answer arrived.');
 }
}
export default function Page(){
 const [message,setMessage]=useState(''),[chats,setChats]=useState([]),[activeId,setActiveId]=useState(null),[loaded,setLoaded]=useState(false),[busyId,setBusyId]=useState(null),[steps,setSteps]=useState([]),[ask,setAsk]=useState(null),[editing,setEditing]=useState(null),[drawer,setDrawer]=useState(false),[search,setSearch]=useState('');
 const [mode,setMode]=useState('demo'),[config,setConfig]=useState(null),[saved,setSaved]=useState([]),[connected,setConnected]=useState(false),[connecting,setConnecting]=useState(false),[notice,setNotice]=useState(''),[useClaude,setClaude]=useState(false),[view,setView]=useState('chat'),[rail,setRail]=useState(false),[undo,setUndo]=useState(null),[draft,setDraft]=useState(null),[liveOpened,setLiveOpened]=useState(false),[note,setNote]=useState(null);
 // Once opened, the live desk is only hidden, never closed.
 useEffect(()=>{if(view==='live')setLiveOpened(true);},[view]);
 // Like the live desk, these stay mounted once opened, so a replay or a half-built trade is still there when you return.
 const [opened,setOpened]=useState({});
 useEffect(()=>{if(view==='replay')setOpened(o=>o[view]?o:{...o,[view]:true});},[view]);
 const composer=useRef(null),end=useRef(null),request=useRef(null);
 const active=chats.find(c=>c.id===activeId),entries=active?.entries??[],busy=busyId!==null,working=busy&&busyId===activeId;
 useEffect(()=>{
  api('/api/config').then(c=>{setConfig(c);applyPrefs(getPrefs(),c);}).catch(e=>setNotice(e.message));api('/api/mcp').then(x=>setConnected(x.connected)).catch(()=>{});
  try{setSaved(JSON.parse(localStorage.getItem('algo-prompts')||'[]').filter(x=>typeof x==='string').slice(0,12));}catch{}
  try{const list=JSON.parse(localStorage.getItem('algo-chats')||'[]').filter(c=>c?.id&&Array.isArray(c.entries)).map(c=>c.entries[0]?.value?{...c,title:chatTitle(c.entries[0].value)}:c);setChats(list);}catch{}
  setLoaded(true);
  const p=new URLSearchParams(location.search).get('groww');if(p){setView('settings');setNotice(p==='connected'?'Groww MCP connected.':p==='cancelled'?'Groww sign-in was cancelled.':'Groww sign-in could not be completed.');history.replaceState(null,'','/');}
 },[]);
 useEffect(()=>{if(loaded)store(chats);},[chats,loaded]);
 // Sidebar can shrink to icons (button, or Cmd/Ctrl+B). Remembered in this browser.
 const toggleRail=()=>setRail(r=>{try{localStorage.setItem('algo-rail',r?'':'1');}catch{}return !r;});
 useEffect(()=>{
  try{setRail(localStorage.getItem('algo-rail')==='1');}catch{}
  const key=e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='b'){e.preventDefault();toggleRail();}};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[]);
 // Messages leave on their own; a ringing price alert stays until you close it.
 useEffect(()=>{if(!notice||notice.startsWith('🔔'))return;const t=setTimeout(()=>{setNotice('');setUndo(null);},6000);return()=>clearTimeout(t);},[notice,undo]);
 // Price alerts are checked once a minute while the app is open.
 useEffect(()=>{const check=()=>api('/api/alerts').then(x=>{if(x.rang?.length)setNotice('🔔 '+x.rang.join(' '));}).catch(()=>{});check();const id=setInterval(check,60000);return()=>clearInterval(id);},[]);
 useEffect(()=>{if(entries.length)end.current?.scrollIntoView({behavior:'smooth',block:'end'});},[activeId,entries.length,working,view]);
 const focus=()=>requestAnimationFrame(()=>composer.current?.focus());
 const fill=s=>{setView('chat');setDrawer(false);setMessage(s);focus();};
 const open=id=>{setAsk(null);setActiveId(id);setEditing(null);setMessage('');setView('chat');setDrawer(false);focus();};
 // Deleting is instant, with a few seconds to take it back.
 function remove(c){
  if(busyId===c.id)request.current?.abort();
  setUndo({chat:c,index:chats.findIndex(x=>x.id===c.id),wasOpen:activeId===c.id});
  setChats(a=>a.filter(x=>x.id!==c.id));
  if(activeId===c.id){setActiveId(null);setEditing(null);setMessage('');}
  setNotice('Chat deleted.');
 }
 function restore(){
  setChats(a=>[...a.slice(0,undo.index),undo.chat,...a.slice(undo.index)]);
  if(undo.wasOpen)setActiveId(undo.chat.id);
  setUndo(null);setNotice('');
 }
 function save(){if(!message.trim())return;const a=[message.trim(),...saved.filter(t=>t!==message.trim())].slice(0,12);setSaved(a);localStorage.setItem('algo-prompts',JSON.stringify(a));setNotice('Prompt saved on this browser.');}
 // Sends `value` after the first `keep` entries of the current chat (fewer than all when editing or retrying).
 async function send(value,keep=editing??entries.length){
  if(busy)return;
  const before=entries.slice(0,keep),prior=before.at(-1),addDates=!useClaude&&prior?.type==='clarify'&&prior.questions.some(q=>q.includes('historical dates'))&&/^(?:(?:for|over|in|during|since|from|between|last|past|this|today|yesterday|dates?)\b|\d{1,4}[-\/ ])/i.test(value);
  const full=addDates?prior.original.replace(/[. ]+$/,'')+', '+value:value;
  const id=activeId??Date.now().toString(36)+Math.random().toString(36).slice(2,6),withUser=[...before,{type:'user',value}];
  const title=chatTitle(withUser[0].value);
  setChats(a=>[{id,title,entries:withUser,updated:Date.now()},...a.filter(c=>c.id!==id)].slice(0,50));
  setActiveId(id);setMessage('');setEditing(null);setBusyId(id);setSteps([]);
  const controller=new AbortController();request.current=controller;
  const reply=entry=>setChats(a=>a.map(c=>c.id===id?{...c,updated:Date.now(),entries:[...c.entries,entry]}:c));
  try{
   const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({stream:true,terse:getPrefs().terse,message:full,mode,useClaude,history:before.slice(-8).map(e=>({role:e.type==='user'?'user':'assistant',text:describe(e).slice(0,700)}))})});
   const {ok,data}=await readSteps(r,step=>setSteps(a=>[...a,step]));if(!ok)throw Error(data.error||'Request failed.');
   // A strategy built in chat goes straight into My library.
   if(data.type==='strategy')try{data.spec={...data.spec,name:saveMine(data.spec)};}catch{}
   reply({...data,original:full});
  }catch(err){reply(err.name==='AbortError'?{type:'stopped',original:full}:{type:'error',value:err.message,original:full});}
  finally{setBusyId(null);request.current=null;focus();}
 }
 const retry=i=>{let k=i-1;while(k>=0&&entries[k].type!=='user')k--;if(k>=0)send(entries[k].value,k);};
 const edit=i=>{setEditing(i);setMessage(entries[i].value);focus();};
 // Data source and Claude follow your settings, limited to what is actually available.
 function applyPrefs(p,c=config){setMode(p.source==='demo'||!c?.groww?'demo':'groww');setClaude(p.useClaude&&!!c?.claude);}
 async function toggleConnection(){
  setConnecting(true);setNotice('');
  try{const r=await api('/api/mcp',{action:connected?'disconnect':'connect'});setConnected(!!r.connected);if(r.url){location.assign(r.url);return;}setNotice(r.connected?'Groww MCP connected.':'Groww MCP disconnected.');}catch(e){setNotice(e.message);}finally{setConnecting(false);}
 }
  // Picking a skill asks for its details, starting from the last stock you looked at.
 const pickSkill=id=>{
  if(!forms[id])return fill('/'+id);
  const last=entries.findLast(e=>e.symbol)?.symbol??'';
  setView('chat');setDrawer(false);setAsk({name:id,values:id==='scan'?{symbols:last}:{symbol:last},at:Date.now()});
 };
 // A typed prompt with something missing opens the form instead of guessing.
 const submit=text=>{const need=needsParams(text);if(need){setAsk({...need,at:Date.now()});setMessage('');}else{setAsk(null);send(text);}};
 const runCommand=command=>{setAsk(null);setView('chat');if(busy)setMessage(command);else send(command);};
 const choose=(response,symbol)=>{const f=response.fields||{};fill('Backtest '+symbol+', '+(f.quantity?f.quantity+' shares':f.budget?'₹'+f.budget:'[shares or budget]')+', from '+(f.from||'[start date]')+' to '+(f.to||'[end date]')+(f.start&&f.end?', '+f.start+' to '+f.end+' IST':'')+'.');};
 const go=name=>{setView(view===name?'chat':name);setDraft(null);setDrawer(false);};
 const shown=chats.filter(c=>c.title.toLowerCase().includes(search.toLowerCase()));
 const body=(e,latest)=>e.type==='backtest'?<Result data={e} connected={connected}/>:e.type==='skill'?<><SkillResult data={e} onPick={pickSkill} onRun={command=>send(command,entries.length)} busy={busy} latest={latest}/><Notes slugs={skillNotes[e.skill]} about={describe(e)} max={4}/></>
  :e.type==='text'?<><Markdown text={e.value}/>{e.sources?.length>0&&<div className="note-sources"><span>From your notes</span>{e.sources.map(s=><button type="button" key={s.slug} onClick={()=>showNote(s.slug)}>{s.title}</button>)}</div>}</>
  :e.type==='strategy'?<section className="module"><h3>{e.spec.name}</h3><p className="subline">Saved to My library. You can edit it, backtest it and copy it as Pine Script.</p>{e.notes&&<p className="notice">{e.notes}</p>}<button className="small primary-soft" onClick={()=>{setDraft(e);setView('builder');}}>Open in strategy builder</button></section>
  :e.type==='clarify'?<section className="module"><h3>One more detail</h3><ul>{e.questions.map(q=><li key={q}>{q}</li>)}</ul><div className="choices">{(e.choices||[]).map(c=><button className="small" key={c.groww_symbol} onClick={()=>choose(e,c.exchange+':'+c.trading_symbol)}>{c.trading_symbol}</button>)}</div></section>
  :e.type==='stopped'?<p className="muted">Stopped.</p>
  :<section className="module"><h3>That didn’t work</h3><p>{e.value}</p></section>;
 const titles={home:'Dashboard',live:'Live desk',replay:'Replay',settings:'Settings',chart:'Superchart',chat:'Research chat',library:'Strategy library',builder:'Strategy builder',brain:'Second brain'};
 // Opens Superchart on the stock you were looking at.
 const showChart=symbol=>{try{localStorage.setItem('algo-chart',JSON.stringify({...JSON.parse(localStorage.getItem('algo-chart')||'{}'),symbol}));}catch{}setView('chart');setDrawer(false);};
 const showNote=slug=>{setNote(slug);setView('brain');setDrawer(false);};
 const showLive=symbol=>{watchLive(symbol);setView('live');setDrawer(false);};
 const askNote=title=>{open(null);setMessage(`What do my notes say about ${title}?`);};
 return <NotesProvider onShelve={showNote} onAsk={useClaude?askNote:null}><div className={'shell '+(rail?'slim':'')}>
 <aside className={'sidebar '+(drawer?'show':'')}><div className="wordmark"><span className="app-mark"><Icon name="mark" size={20}/></span><div><b>TradeThesis</b><span>RESEARCH LAB</span></div></div><button className="new-chat" onClick={()=>open(null)} title="New chat"><Icon name="newChat"/>New chat</button>
 <div className="side-label">MARKETS</div>
 <button className={'side-link home-link '+(view==='home'?'active':'')} onClick={()=>{setView('home');setDrawer(false);}} aria-current={view==='home'?'page':undefined} title="Dashboard"><Icon name="dashboard"/>Dashboard</button>
 <button title="Live desk" className={'side-link '+(view==='live'?'active':'')} onClick={()=>go('live')} aria-pressed={view==='live'}><Icon name="live"/>Live desk</button>
 <button title="Superchart" className={'side-link chart-link '+(view==='chart'?'active':'')} onClick={()=>go('chart')} aria-pressed={view==='chart'}><Icon name="chart"/>Superchart</button>
 <div className="side-label">PRACTICE</div>
 <button title="Replay" className={'side-link '+(view==='replay'?'active':'')} onClick={()=>go('replay')} aria-pressed={view==='replay'}><Icon name="replay"/>Replay</button>
 <div className="side-label">STRATEGIES</div>
 <button title="Strategy library" className={'side-link library-link '+(view==='library'?'active':'')} onClick={()=>go('library')} aria-pressed={view==='library'}><Icon name="book"/>Strategy library</button>
 <button title="Strategy builder" className={'side-link builder-link '+(view==='builder'?'active':'')} onClick={()=>go('builder')} aria-pressed={view==='builder'}><Icon name="code"/>Strategy builder</button>
 <div className="side-label">KNOWLEDGE</div>
 <button title="Second brain" className={'side-link '+(view==='brain'?'active':'')} onClick={()=>go('brain')} aria-pressed={view==='brain'}><Icon name="brain"/>Second brain</button>
 {chats.length>5&&<input className="chat-search" type="search" placeholder="Search chats" aria-label="Search chats" value={search} onChange={e=>setSearch(e.target.value)}/>}
 {shown.map((c,i)=><Fragment key={c.id}>{(!i||dayLabel(shown[i-1].updated)!==dayLabel(c.updated))&&<div className="side-label">{dayLabel(c.updated).toUpperCase()}</div>}<div className={'chat-row '+(c.id===activeId&&view==='chat'?'current':'')}><button onClick={()=>open(c.id)} title={c.title}>{c.title}</button><button className="delete" onClick={()=>remove(c)} aria-label={'Delete chat '+c.title}><Icon name="trash" size={14}/></button></div></Fragment>)}
 {saved.length>0&&<><div className="side-label">SAVED PROMPTS</div>{saved.map(t=><button className="side-link saved" key={t} onClick={()=>fill(t)} title={t}><Icon name="bookmark"/><span>{t}</span></button>)}</>}
 <div className="side-foot"><button title="Settings" className={'side-link settings-link '+(view==='settings'?'active':'')} onClick={()=>go('settings')} aria-pressed={view==='settings'}><Icon name="settings"/>Settings</button></div>
 <div className="side-bottom"><span className="dot"/> No real orders</div></aside>
 {drawer&&<button className="scrim" aria-label="Close menu" onClick={()=>setDrawer(false)}/>}
 <main className="main"><header className="top"><div><button className="icon-button mobile-new" onClick={()=>setDrawer(true)} aria-label="Open menu"><Icon name="menu"/></button><button className="icon-button rail-toggle" onClick={toggleRail} aria-label={rail?'Expand sidebar':'Collapse sidebar'} aria-pressed={rail} data-tip={(rail?'Expand':'Collapse')+' sidebar  ⌘B'}><Icon name="rail"/></button><b>{titles[view]}</b></div><div className="top-actions"><Screener ai={useClaude} onLive={showLive} onChart={showChart}/><MarketClock/><ThemeToggle/><button className="icon-button mobile-new" onClick={()=>open(null)} aria-label="New chat"><Icon name="newChat"/></button><button className="icon-button" onClick={()=>go('settings')} aria-label="Settings" aria-pressed={view==='settings'} data-tip={view==='settings'?'Close settings':'Settings'}><Icon name={view==='settings'?'close':'settings'}/></button></div></header>
 {notice&&<div className="toast" role="status"><span>{notice}</span>{undo&&<button type="button" className="undo" onClick={restore}>Undo</button>}<button type="button" className="icon-button" aria-label="Dismiss message" onClick={()=>{setNotice('');setUndo(null);}}><Icon name="close" size={14}/></button></div>}
 {liveOpened&&<div className="live-keep" hidden={view!=='live'}><LiveDesk ai={useClaude} onChart={showChart} active={view==='live'}/></div>}
 {opened.replay&&<div className="practice-keep" hidden={view!=='replay'}><ReplayDesk active={view==='replay'}/></div>}
 {view==='home'?(loaded?<Dashboard chats={chats} onOpen={open} onNew={()=>open(null)} onRun={runCommand} onSkill={pickSkill} onChart={showChart} onLive={showLive}/>:<div className="dash"/>):view==='settings'?<Settings config={config} connected={connected} connecting={connecting} onConnect={toggleConnection} onChange={p=>applyPrefs(p)} onAi={change=>{const next={...config,...change};setConfig(next);applyPrefs(getPrefs(),next);}} counts={{chats:chats.length,prompts:saved.length}} onClearChats={()=>{request.current?.abort();setChats([]);setActiveId(null);}} onClearPrompts={()=>{setSaved([]);localStorage.removeItem('algo-prompts');}}/>:view==='live'||view==='replay'?null:view==='chart'?<SuperChart onRun={runCommand} busy={busy} onLive={showLive}/>:view==='library'?<Library onEdit={spec=>{setDraft({spec});setView('builder');}}/>:view==='builder'?<Builder initial={draft}/>:view==='brain'?<Brain slug={note} onOpen={setNote} onAsk={useClaude?askNote:null}/>:<>
 <div className={'thread '+(!entries.length?'empty':'')}>
 {!entries.length?<Welcome actions={{fill,skill:pickSkill,view:setView}}/>:entries.map((e,i)=><article key={activeId+i} className={'message '+e.type}>
 {e.type==='user'?<><p>{e.value}</p><div className="message-tools"><Copy text={e.value}/><button className="mini" onClick={()=>edit(i)} disabled={busy}><Icon name="edit" size={13}/>Edit</button></div></>:<>{e.interpreted&&<p className="ran">Ran <code>{e.interpreted}</code></p>}{body(e,i===entries.length-1)}<div className="message-tools">{e.type==='text'&&<Copy text={e.value}/>}{i===entries.length-1&&<button className="mini" onClick={()=>retry(i)} disabled={busy}><Icon name="retry" size={13}/>Retry</button>}</div></>}
 </article>)}
 {working&&<Progress steps={steps}/>}<div ref={end}/>
 </div>
 <div className="dock">{ask&&<ParamPrompt key={ask.at} ask={ask} busy={busy} onRun={runCommand} onClose={()=>{setAsk(null);focus();}}/>}<SkillBar onPick={pickSkill}/><Composer inputRef={composer} value={message} onChange={setMessage} onSend={submit} onStop={()=>request.current?.abort()} busy={busy} lastSymbol={entries.findLast(e=>e.symbol)?.symbol??''} lastSent={entries.findLast(e=>e.type==='user')?.value} editing={editing!==null} onCancelEdit={()=>{setEditing(null);setMessage('');}}><select value={mode} aria-label="Data source" onChange={e=>setMode(e.target.value)}><option value="demo">Demo data</option><option value="groww" disabled={!config?.groww}>Groww API</option></select><button className="icon-button" type="button" onClick={save} aria-label="Save prompt" disabled={!message.trim()}><Icon name="bookmark" size={17}/></button></Composer><p>Paper mode only. No order will be placed.</p></div></>}
 </main></div></NotesProvider>;
}
