'use client';
import {useMemo,useState} from 'react';
import {charges,positionSize,riskCheck} from '@tradethesis/core/sizing.mjs';
import {tradeSignals,scanSignal,alertSignal,positionSignal,overall} from '@tradethesis/core/signals.mjs';
import {PriceChart} from './charts';
import Markdown from './markdown';
import Icon from './icons';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
import './nextday.css';
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const signedMoney=n=>(n<0?'−':'+')+money(Math.abs(n));
const pct=n=>Number(n).toFixed(0)+'%';
export const skillList=[
 ['plan','Plan next day'],['nextday','Levels'],['report','PDF report'],['trade','Full ticket'],['scan','Scan'],['entry','Entry'],['exit','Exit'],['size','Size'],['risk','Risk'],['odds','Odds'],['news','News'],['analyst','Results'],['insiders','Insiders'],['alerts','Alerts'],['broker','Paper broker']
];
export function SkillBar({onPick}){
 return <nav className="skillbar" aria-label="Day trader skills">{skillList.map(([id,label])=><button type="button" key={id} onClick={()=>onPick(id)} title={'/'+id}><Icon name={id} size={16}/>{label}</button>)}</nav>;
}

// Shared frame: what ran, the answer in one line, the detail, then what to do next.
function Card({icon,title,meta,verdict,tone='plain',children,actions,onRun,busy,note}){
 return <section className="sk">
  <header className="sk-head"><span className="sk-icon"><Icon name={icon} size={20}/></span><div><h3>{title}</h3><p>{meta}</p></div></header>
  {verdict&&<div className={'sk-verdict '+tone}>{verdict}</div>}
  <div className="sk-body">{children}</div>
  {actions?.length>0&&<footer className="sk-actions"><span>Next</span>{actions.map(([label,command,glyph])=><button key={command} disabled={busy} onClick={()=>onRun(command)} title={command}><Icon name={glyph} size={15}/>{label}</button>)}</footer>}
  {note&&<p className="sk-note">{note}</p>}
 </section>;
}
const Stat=({label,value,tone,sub})=><div className="sk-stat"><dt>{label}</dt><dd className={tone}>{value}</dd>{sub&&<small>{sub}</small>}</div>;
function Tabs({tabs,value,onChange}){
 return <div className="tabs" role="tablist">{tabs.map(([k,v])=><button key={k} role="tab" aria-selected={value===k} onClick={()=>onChange(k)}>{v}</button>)}</div>;
}

const moods={positive:['▲','Positive'],neutral:['●','Neutral'],negative:['▼','Negative']};
// Colour bar: how many facts point each way. Tap a colour to see only those.
function Mood({items,filter,onFilter}){
 return <div className="mood" role="group" aria-label="Filter by sentiment">{Object.keys(moods).map(k=>{const n=items.filter(x=>x.sentiment===k).length;return n>0&&<button type="button" key={k} className={k} style={{flexGrow:n}} aria-pressed={filter===k} onClick={()=>onFilter(filter===k?'all':k)}><b>{moods[k][0]} {n}</b><span>{moods[k][1]}</span></button>;})}</div>;
}
function Reading({items,title='Reading'}){
 const [filter,setFilter]=useState('all');
 if(!items.length)return null;
 // A filter whose items have gone (capital slider moved) shows everything again.
 const matching=items.filter(x=>x.sentiment===filter),shown=matching.length?matching:items;
 return <div className="reading"><div className="reading-head"><b>{title}: {overall(items).label.toLowerCase()}</b><span>Tap a colour to filter</span></div>
  <Mood items={items} filter={filter} onFilter={setFilter}/>
  <ul className="signals">{shown.map((x,i)=><li key={i+x.title} className={x.sentiment}><b><i aria-label={moods[x.sentiment][1]}>{moods[x.sentiment][0]}</i>{x.title}</b>{x.why&&<span>{x.why}</span>}</li>)}</ul>
 </div>;
}

// Drag the exit price to see what the trade makes or loses, charges included.
function WhatIf({plan,qty}){
 const [price,setPrice]=useState(plan.target);
 const net=qty*(price-plan.entry)-charges(qty,plan.entry,price);
 return <div className="whatif">
  <label><span>What if you sell at <b>{money(price)}</b></span><strong className={net<0?'loss':'profit'}>{signedMoney(net)}</strong>
  <input type="range" min={plan.stop} max={plan.target} step={0.05} value={price} onChange={e=>setPrice(Number(e.target.value))} aria-label="Exit price"/></label>
  <div className="whatif-ends"><button onClick={()=>setPrice(plan.stop)}>Stop {money(plan.stop)}</button><button onClick={()=>setPrice(plan.entry)}>Same price</button><button onClick={()=>setPrice(plan.target)}>Target {money(plan.target)}</button></div>
 </div>;
}
function Checks({risk}){
 const failed=risk.checks.filter(c=>!c.ok).length;
 return <><p className="sk-explain">{failed?`${failed} of ${risk.checks.length} safety limits broken. Do not take this trade as sized.`:`All ${risk.checks.length} safety limits passed. This limits the damage; it does not make the trade likely to win.`}</p>
  <ul className="checks">{risk.checks.map(c=><li key={c.name} className={c.ok?'ok':'bad'}><span><Icon name={c.ok?'pass':'fail'} size={15}/>{c.name}</span><b>{c.detail}</b></li>)}</ul><p className="sk-fine">Exchange circuit limits are not checked.</p></>;
}
function Odds({o}){
 if(o.refused)return <p className="sk-explain">{o.refused}</p>;
 const parts=[['up','Hit target',o.target],['mid','Still open at 15:00',o.neither],['down','Hit stop',o.stop]];
 return <div className="odds">
  <p className="sk-explain">In past replays, about <b>{Math.round(o.stop/10)} in 10</b> hit the stop and <b>{Math.round(o.target/10)} in 10</b> hit the target. {o.netR<0?'On average this setup lost money after charges.':'On average it made money after charges.'}</p>
  <div className="odds-bar" role="img" aria-label={parts.map(p=>p[1]+' '+pct(p[2])).join(', ')}>{parts.map(p=><span key={p[0]} className={p[0]} style={{flexGrow:p[2]}} title={p[1]+' '+pct(p[2])}/>)}</div>
  <dl className="sk-stats">{parts.map(p=><Stat key={p[0]} label={p[1]} value={pct(p[2])}/>)}<Stat label="Average result" value={o.netR.toFixed(2)+'R'} tone={o.netR<0?'loss':'profit'} sub="R = the amount risked"/></dl>
  <p className="sk-fine">{o.verdict}. {o.replays.toLocaleString('en-IN')} replays built from {o.sessions} past sessions. Not a prediction.</p>
 </div>;
}

function Trade({data,onRun,busy,latest}){
 const {entry,candles,symbol,date}=data,plan=data.plan&&!data.plan.refused?data.plan:null;
 const [capital,setCapital]=useState(data.capital);
 // Size and risk follow the capital slider without asking the server again.
 const size=useMemo(()=>plan?positionSize(plan,capital):null,[plan,capital]);
 const risk=useMemo(()=>plan?riskCheck(entry,plan,size,capital):null,[plan,entry,size,capital]);
 const tabs=[['plan','Plan'],data.size&&['size','Position size'],data.risk&&['risk','Risk check'],data.odds&&['odds','Odds'],['chart','Chart']].filter(Boolean);
 const first={risk:'risk',odds:'odds',size:'size'}[data.skill];
 const [tab,setTab]=useState(tabs.some(t=>t[0]===first)?first:'plan');
 const levels=useMemo(()=>plan?[{price:plan.target,title:'Target',color:'#1a7a50'},{price:plan.entry,title:'Entry',color:'#141414',dashed:true},{price:plan.stop,title:'Stop',color:'#9c3d35'}]:entry.high?[{price:entry.high,title:'Range high',color:'#777777',dashed:true},{price:entry.low,title:'Range low',color:'#777777',dashed:true}]:[],[plan,entry]);
 const signals=tradeSignals({entry,plan:data.plan,size:data.size?size:null,risk:data.risk?risk:null,odds:data.odds});
 const chart=candles?.length?<PriceChart candles={candles} levels={levels} intraday height={270} label={symbol+' five-minute candles for '+date}/>:null;
 let verdict,tone='plain';
 if(entry.status==='nodata')verdict=<><b>No data</b><span>There is no complete 09:15–09:30 opening range for this day. It may be a holiday, or the market has not opened.</span></>;
 else if(entry.status==='waiting')verdict=<><b>Wait</b><span>No candle has closed above {money(entry.high)} yet. Price is {money(entry.last)}.</span></>;
 else if(entry.status==='none')verdict=<><b>No trade</b><span>Price never closed above the opening-range high of {money(entry.high)} before 14:45.</span></>;
 else if(!plan){verdict=<><b>{data.plan?'Skip':'Breakout at '+entry.time}</b><span>{data.plan?.refused??'Closed at '+money(entry.price)+', above the opening range.'}</span></>;tone=data.plan?'bad':'good';}
 else if(data.size&&!risk.pass){verdict=<><b>Blocked</b><span>The breakout happened at {entry.time}, but {size.qty?'a safety limit is broken':'one share would risk more than your limit'}.</span></>;tone='bad';}
 else{verdict=<><b>Breakout at {entry.time}</b><span>{data.size?<>Buy <em>{size.qty}</em> at {money(plan.entry)} to risk {money(size.maxLoss)} for a possible {money(size.gain)}.</>:<>Entry {money(plan.entry)}, stop {money(plan.stop)}, target {money(plan.target)}.</>}</span></>;tone='good';}
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
 const actions=[
  data.skill!=='trade'&&['Full ticket','/trade '+symbol+' '+capital+' '+date,'trade'],
  plan&&['Alert at target','/alerts '+symbol+' above '+plan.target,'alerts'],
  entry.status==='waiting'&&['Alert on breakout','/alerts '+symbol+' above '+entry.high,'alerts'],
  ['News','/news '+symbol,'news'],['Insiders','/insiders '+symbol,'insiders'],
  latest&&plan&&risk.pass&&date===today&&['Paper order','/broker '+symbol+' '+capital,'broker']
 ].filter(Boolean);
 return <Card icon={data.skill} title={symbol} meta={'/'+data.skill+' · '+date+' · '+data.source} verdict={verdict} tone={tone} actions={actions} onRun={onRun} busy={busy} note="Paper only. No order was placed.">
  {entry.high&&<dl className="sk-stats"><Stat label="Opening range" value={money(entry.low)+' – '+money(entry.high)} sub="09:15 to 09:30"/><Stat label="Last price" value={money(entry.last)}/>{entry.status==='triggered'&&<Stat label="Breakout close" value={money(entry.price)} sub={entry.time+' IST'}/>}</dl>}
  <Reading items={signals} title="Signals"/>
  {!plan?chart:<>
   <Tabs tabs={tabs} value={tab} onChange={setTab}/>
   {tab==='plan'&&<><dl className="sk-stats"><Stat label="Buy at" value={money(plan.entry)}/><Stat label="Stop loss" value={money(plan.stop)} tone="loss" sub={'−'+((1-plan.stop/plan.entry)*100).toFixed(1)+'%'}/><Stat label="Target" value={money(plan.target)} tone="profit" sub={'+'+((plan.target/plan.entry-1)*100).toFixed(1)+'%'}/><Stat label="Exit by" value={plan.flatBy} sub="even if neither hit"/></dl><p className="sk-explain">You risk {money(plan.risk)} a share to try to make {money(plan.target-plan.entry)}. The stop sits at the middle of the opening range.</p><WhatIf key={size.qty} plan={plan} qty={size.qty||1}/><p className="sk-fine">For {size.qty||1} share{size.qty>1?'s':''}, charges included.</p></>}
   {tab==='size'&&<>
    <div className="capital-pick"><label><span>Your capital <b>{money(capital)}</b></span><input type="range" min={1000} max={Math.max(500000,data.capital)} step={1000} value={capital} onChange={e=>setCapital(Number(e.target.value))}/></label><div className="chips">{[10000,25000,50000,100000].map(v=><button key={v} aria-pressed={capital===v} onClick={()=>setCapital(v)}>{money(v)}</button>)}</div></div>
    <div className="qty"><strong>{size.qty}</strong><span>shares</span></div>
    <dl className="sk-stats"><Stat label="Order value" value={money(size.value)}/><Stat label="Most you lose" value={money(size.maxLoss)} tone="loss"/><Stat label="If target hits" value={money(size.gain)} tone="profit"/><Stat label="Charges (approx.)" value={money(size.fees)}/></dl>
    <p className="sk-explain">{size.qty?`Limited by the ${size.limit}.`:'Even one share would break the 1% loss limit. Add capital or skip this trade.'}</p>
   </>}
   {tab==='risk'&&<Checks risk={risk}/>}
   {tab==='odds'&&<Odds o={data.odds}/>}
   {tab==='chart'&&chart}
  </>}
 </Card>;
}

// The signature of this card: tomorrow's levels as a ladder, the close in the middle.
function Ladder({data}){
 const {resistances,supports,day}=data;
 const rung=(x,kind,n)=><li key={kind+n} className={kind} style={{'--i':kind==='r'?3-n:3+n}}>
  <span className="nd-tag">{kind.toUpperCase()}{n}</span>
  <b>{money(x.price)}</b>
  <em>{x.price>day.close?'+':'−'}{Math.abs((x.price/day.close-1)*100).toFixed(1)}%</em>
  <span className="nd-strength" role="img" aria-label={['Weak','Fair','Strong'][x.strength-1]+' level'} title={['Weak','Fair','Strong'][x.strength-1]+' level'}>{[1,2,3].map(i=><i key={i} className={i<=x.strength?'on':''}/>)}</span>
  <small>{x.why.join(' · ')}</small>
 </li>;
 return <ol className="nd-ladder" aria-label="Resistance and support levels">
  {resistances.map((x,i)=>rung(x,'r',i+1)).reverse()}
  <li className="nd-close" style={{'--i':3}}><span className="nd-tag">Close</span><b>{money(day.close)}</b><em>{day.change>=0?'+':'−'}{Math.abs(day.change).toFixed(1)}% today</em><small>Pivot {money(data.pivot)} · usual day’s range {money(Math.round(data.atr*100)/100)}</small></li>
  {supports.map((x,i)=>rung(x,'s',i+1))}
 </ol>;
}
const planName={breakout:'If it breaks out',dip:'If it dips'};
function NextDay({data,onRun,busy}){
 const {symbol,session,plans,signals,candles,capital}=data,planned=data.skill==='plan';
 const [tab,setTab]=useState('plan'),[filter,setFilter]=useState('all');
 const mood=planned?{...data.stance,tone:data.stance.tone}:overall(signals);
 const items=data.news?.items??[],stories=filter==='all'?items:items.filter(n=>n.sentiment===filter);
 const label=iso=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-IN',{timeZone:'UTC',weekday:'long',day:'numeric',month:'short'});
 const levels=useMemo(()=>[...data.resistances.map((x,i)=>({price:x.price,title:'R'+(i+1),color:'#9c3d35',dashed:true})),...data.supports.map((x,i)=>({price:x.price,title:'S'+(i+1),color:'#1a7a50',dashed:true}))],[data]);
 const actions=[...plans.map(p=>['Alert at '+money(p.level),'/alerts '+symbol+(p.kind==='breakout'?' above ':' below ')+p.level,'alerts']),['News','/news '+symbol,'news'],['Full report','/report '+symbol+' '+capital,'report']];
 return <Card icon={planned?'plan':'nextday'} title={planned?symbol+' · plan for '+label(data.nextDate):symbol+' · next session'} meta={'After '+label(session)+' · '+data.source} tone={mood.tone} actions={actions} onRun={onRun} busy={busy} note={'Levels come from past prices and headlines from the last 7 days. They are places to watch, not predictions.'+(planned?' Exchange holidays are not checked.':'')+' Paper only.'}
  verdict={planned?<><b>{mood.label}</b><span>{mood.why[0]} {mood.why[1]}</span></>:<><b>{mood.label} close</b><span>Resistance <em>{money(data.resistances[0].price)}</em>, support <em>{money(data.supports[0].price)}</em>.</span></>}>
  {!data.closed&&<p className="notice">This session may not be finished. Run it again after 15:30 for final levels.</p>}
  <Tabs tabs={[['plan','Entry and stops'],['levels','Levels'],planned&&['news','News'+(items.length?' '+items.length:'')],['chart','Chart'],['why','Why']].filter(Boolean)} value={tab} onChange={setTab}/>
  {tab==='plan'&&planned&&<div className="nd-gates" role="group" aria-label="How the verdict was reached">
   <div className={data.chartMood.tone}><small>Chart</small><b>{data.chartMood.label}</b></div><span aria-hidden="true">+</span>
   <div className={data.newsMood?.tone??'plain'}><small>News</small><b>{data.newsMood?.label??'None found'}</b></div><span aria-hidden="true">→</span>
   <div className={'verdict '+data.stance.tone}><small>Verdict</small><b>{data.stance.label}</b></div>
  </div>}
  {tab==='plan'&&<div className="nd-plans">{plans.map(p=><article key={p.kind}>
   <h4>{planName[p.kind]}</h4>
   <p>{p.when}</p>
   <dl>
    <div className="nd-target"><dt>Target</dt><dd>{money(p.target)}</dd><small>+{((p.target/p.entry-1)*100).toFixed(1)}%</small></div>
    <div className="nd-entry"><dt>Entry</dt><dd>{money(p.entry)}</dd><small>{p.reward.toFixed(1)} : 1</small></div>
    <div className="nd-stop"><dt>Stop loss</dt><dd>{money(p.stop)}</dd><small>−{((1-p.stop/p.entry)*100).toFixed(1)}%</small></div>
   </dl>
   <p className="nd-size">{p.size.qty?<><b>{p.size.qty} share{p.size.qty>1?'s':''}</b> of {money(capital)}: lose {money(Math.round(p.size.maxLoss))} at the stop, make {money(Math.round(p.size.gain))} at the target.</>:<>{money(capital)} is too little: one share would risk more than 1% of it.</>}</p>
   <p className="nd-skip">{p.skip}</p>
  </article>)}</div>}
  {tab==='plan'&&planned&&<ol className="nd-before"><li className="head">Before the open</li>{data.before.map(b=><li key={b}>{b}</li>)}</ol>}
  {tab==='news'&&(items.length?<>
   <Mood items={items} filter={filter} onFilter={setFilter}/>
   <ol className="news">{stories.map(n=><li key={n.link} className={n.sentiment}><a href={n.link} target="_blank" rel="noreferrer noopener"><span>{n.title}</span><small>{n.sentiment&&<i>{moods[n.sentiment][0]} {moods[n.sentiment][1]}</i>}{n.source}{n.risk&&<em>Price-moving</em>}</small>{n.why&&<small className="why">{n.why}</small>}<Icon name="external" size={14}/></a></li>)}</ol>
   <p className="sk-fine">{data.news.method==='claude'?'Sentiment judged by your AI from headlines only.':'Sentiment guessed from keywords.'}</p></>:<p className="sk-explain">{data.news?.error??'No headlines this week.'}</p>)}
  {tab==='levels'&&<Ladder data={data}/>}
  {tab==='chart'&&<PriceChart candles={candles} levels={levels} height={320} label={symbol+' daily candles with support and resistance'}/>}
  {tab==='why'&&<><Reading items={signals} title="The close"/>{planned&&<ul className="nd-why">{data.stance.why.map(w=><li key={w}>{w}</li>)}</ul>}</>}
 </Card>;
}

const meaning={'20-day breakout':'Closed higher than any of the last 20 days.','Bull flag':'A strong rise followed by a tight pause.','Reclaimed 20-day average':'Climbed back above its 20-day average.',Oversold:'Fallen fast (RSI under 30).','Oversold bounce':'Was oversold yesterday and closed up.'};
function Scan({data,onRun,busy}){
 const [filter,setFilter]=useState('all'),[open,setOpen]=useState(null);
 const read=data.rows.map(r=>({...r,...scanSignal(r)})),matched=read.filter(r=>r.hits?.length),mood=overall(read);
 const rows=filter==='all'?read:read.filter(r=>r.sentiment===filter);
 return <Card icon="scan" title="Daily scan" meta={data.date+' · '+data.source} tone={mood.tone} verdict={<><b>{mood.label}</b><span>{mood.up} positive, {mood.flat} neutral, {mood.down} negative. {matched.length?matched.map(r=>r.symbol).join(', ')+' matched a rule.':'No stock matched a rule.'} Tap a row for detail.</span></>} note="A match means a rule fired. It is not a buy signal.">
  <Mood items={read} filter={filter} onFilter={setFilter}/>
  {rows.map(r=><div className={'scan-item '+r.sentiment} key={r.symbol}>
   <button className="scan-line" aria-expanded={open===r.symbol} onClick={()=>setOpen(open===r.symbol?null:r.symbol)}><b>{r.symbol}</b>{r.error?<span className="muted">{r.error}</span>:<><span>{money(r.close)} <em className={r.change<0?'loss':'profit'}>{r.change>=0?'▲':'▼'} {Math.abs(r.change).toFixed(1)}%</em></span><span className="tags">{r.hits.map(h=><span className="tag" key={h}>{h}</span>)}{!r.hits.length&&<span className="tag off">No match</span>}{r.thin&&<span className="tag warn">Thin trading</span>}</span></>}</button>
   {!r.error&&<span className="scan-why">{moods[r.sentiment][0]} {r.why}</span>}
   {open===r.symbol&&!r.error&&<div className="scan-detail">
    <div className="rsi"><span>RSI {r.rsi.toFixed(0)} · {r.rsi<30?'oversold':r.rsi>70?'overbought':'neutral'}</span><div><i style={{left:r.rsi+'%'}}/></div></div>
    {r.hits.map(h=><p className="sk-explain" key={h}><b>{h}.</b> {meaning[h]}</p>)}
    <div className="sk-actions flat">{[['Full ticket','/trade '+r.symbol+' '+getPrefs().capital,'trade'],['News','/news '+r.symbol,'news'],['Results','/analyst '+r.symbol,'analyst']].map(([l,c,i])=><button key={c} disabled={busy} onClick={()=>onRun(c)}><Icon name={i} size={15}/>{l}</button>)}</div>
   </div>}
  </div>)}
 </Card>;
}

const ago=d=>{const h=Math.max(0,(Date.now()-new Date(d))/3600000);return h<1?'just now':h<24?Math.floor(h)+'h ago':Math.floor(h/24)+'d ago';};
function News({data,onRun,busy}){
 const [filter,setFilter]=useState('all'),[all,setAll]=useState(false);
 const items=data.items,s=data.symbol,rated=items.some(n=>n.sentiment);
 const flagged=items.filter(n=>n.risk).length,{up,down,flat,label,tone}=overall(items);
 const list=filter==='all'?items:filter==='risk'?items.filter(n=>n.risk):items.filter(n=>n.sentiment===filter),shown=all?list:list.slice(0,5);
 const choose=k=>{setFilter(filter===k?'all':k);setAll(false);};
 return <Card icon="news" title={s+' in the news'} meta={data.company+' · last 7 days · Google News'} tone={rated?tone:'plain'}
  verdict={!items.length?<><b>No stories</b><span>Nothing found this week.</span></>:rated?<><b>{label}</b><span>{up} positive, {flat} neutral, {down} negative out of {items.length} stories.{flagged?` ${flagged} could move the price sharply.`:''}</span></>:<><b>{items.length} stories</b><span>Run /news {s} again to score their sentiment.</span></>}
  actions={[['Refresh','/news '+s,'retry'],['Results','/analyst '+s,'analyst'],['Insiders','/insiders '+s,'insiders'],['Full ticket','/trade '+s+' '+getPrefs().capital,'trade']]} onRun={onRun} busy={busy} note={(data.method==='keywords'?'Sentiment guessed from keywords because Claude did not answer. ':rated?'Sentiment judged by Claude from headlines only. ':'')+'It describes the tone of the news, not where the price will go.'}>
  {rated&&<Mood items={items} filter={filter} onFilter={k=>{setFilter(k);setAll(false);}}/>}
  {(flagged>0||filter!=='all')&&<div className="chips"><button aria-pressed={filter==='all'} onClick={()=>choose('all')}>All {items.length}</button>{flagged>0&&<button aria-pressed={filter==='risk'} onClick={()=>choose('risk')}>Price-moving {flagged}</button>}</div>}
  <ol className="news">{shown.map(n=><li key={n.link} className={n.sentiment}><a href={n.link} target="_blank" rel="noreferrer noopener"><span>{n.title}</span><small>{n.sentiment&&<i>{moods[n.sentiment][0]} {moods[n.sentiment][1]}</i>}{n.source} · {ago(n.date)}{n.risk&&<em>Price-moving</em>}</small>{n.why&&<small className="why">{n.why}</small>}<Icon name="external" size={14}/></a></li>)}</ol>
  {list.length>5&&<button className="more" onClick={()=>setAll(!all)}>{all?'Show fewer':'Show all '+list.length}</button>}
 </Card>;
}
function Research({data,onRun,busy}){
 const s=data.symbol,results=data.skill==='analyst',items=data.items??[],mood=overall(items);
 return <Card tone={items.length?mood.tone:'plain'} verdict={items.length>0&&<><b>{mood.label}</b><span>{mood.up} positive, {mood.flat} neutral, {mood.down} negative out of {items.length} findings.</span></>} icon={data.skill} title={s+(results?' results':' insider activity')} meta={data.company+' · found by web search'} actions={[results?['Insiders','/insiders '+s,'insiders']:['Results','/analyst '+s,'analyst'],['News','/news '+s,'news'],['Full ticket','/trade '+s+' '+getPrefs().capital,'trade']]} onRun={onRun} busy={busy} note="Gathered by web search, not from an exchange feed. Check figures against the NSE filing.">
  <Reading items={items} title="Findings"/>
  {items.length?<details className="full"><summary>Full report and sources</summary><div className="research"><Markdown text={data.markdown}/></div></details>:<div className="research"><Markdown text={data.markdown}/></div>}
 </Card>;
}

function Alerts({data,onRun,busy,latest}){
 const [symbol,setSymbol]=useState(''),[side,setSide]=useState('above'),[price,setPrice]=useState('');
 const waiting=data.alerts.filter(a=>!a.hit).length;
 const read=data.alerts.map(a=>alertSignal(a,data.prices?.[a.symbol]));
 return <Card icon="alerts" title="Price alerts" meta="Checked every minute while the app is open" verdict={<><b>{waiting} waiting</b><div>{data.message.startsWith('**Your alerts**')?(data.alerts.length-waiting)+' already rang.':<Markdown text={data.message}/>}</div></>}>
  <ul className="rows">{data.alerts.map((a,i)=><li key={i} className={read[i].sentiment}><div><b>{moods[read[i].sentiment][0]} {read[i].title}</b><small>{read[i].why}</small></div><span className={'tag '+(a.hit?'':'off')}>{a.hit?'Rang':'Waiting'}</span>{latest&&<button disabled={busy} onClick={()=>onRun('/alerts clear '+a.symbol)} aria-label={'Remove all '+a.symbol+' alerts'}><Icon name="trash" size={14}/></button>}</li>)}</ul>
  <form className="alert-form" onSubmit={e=>{e.preventDefault();if(symbol&&price&&!busy)onRun('/alerts '+symbol.trim()+' '+side+' '+price);}}><input aria-label="Symbol" placeholder="SYMBOL" value={symbol} onChange={e=>setSymbol(e.target.value.toUpperCase())}/><select aria-label="Direction" value={side} onChange={e=>setSide(e.target.value)}><option>above</option><option>below</option></select><input aria-label="Price" type="number" step="0.05" min="0" placeholder="Price ₹" value={price} onChange={e=>setPrice(e.target.value)}/><button disabled={busy||!symbol||!price}>Add alert</button></form>
 </Card>;
}
function Broker({data,onRun,busy,latest}){
 const p=data.pending,positions=data.positions??[];
 const held=positions.map(x=>positionSignal(x,data.prices?.[x.symbol]));
 return <Card icon="broker" title="Paper broker" meta="Practice orders only. Nothing reaches an exchange." verdict={<div><Markdown text={data.message.startsWith('**Paper broker**')?(positions.length?`You hold ${positions.length} paper position${positions.length>1?'s':''}.`:'No open positions. Start with `/broker SPAL 10000`.'):data.message}/></div>} note="Stops and targets are not triggered automatically.">
  {p&&latest&&<div className="ticket"><dl className="sk-stats"><Stat label="Waiting for you" value={'Buy '+p.qty+' '+p.symbol}/><Stat label="At" value={money(p.entry)}/><Stat label="Stop" value={money(p.stop)} tone="loss"/><Stat label="Target" value={money(p.target)} tone="profit"/></dl><div className="sk-actions flat"><button className="approve" disabled={busy} onClick={()=>onRun('/broker approve')}><Icon name="check" size={15}/>Approve paper order</button><button disabled={busy} onClick={()=>onRun('/broker cancel')}>Discard</button></div></div>}
  {positions.length>0&&<><h4>Open positions: {overall(held).label.toLowerCase()}</h4><ul className="rows">{held.map(x=><li key={x.title} className={x.sentiment}><div><b>{moods[x.sentiment][0]} {x.title}</b><small>{x.why}</small></div>{x.net!=null&&<strong className={x.net<0?'loss':'profit'}>{signedMoney(x.net)}</strong>}</li>)}</ul>{latest&&<button className="more" disabled={busy} onClick={()=>onRun('/broker flatten')}>Close all positions</button>}</>}
  {data.log?.length>0&&<><h4>Recent activity</h4><ul className="rows">{data.log.map((l,i)=><li key={i} className={l.net>0?'positive':l.net<0?'negative':'neutral'}><div><b>{l.action} {l.qty} {l.symbol}</b><small>{l.date} at {money(l.price)}</small></div>{l.net!=null&&<strong className={l.net<0?'loss':'profit'}>{signedMoney(l.net)}</strong>}</li>)}</ul></>}
 </Card>;
}
function Report({data,onRun,busy}){
 const [tab,setTab]=useState('summary'),[making,setMaking]=useState(false),[failed,setFailed]=useState('');
 const s=data.symbol,{tests,price}=data,mood=overall(data.summary);
 const download=async()=>{
  setMaking(true);setFailed('');
  try{const [{jsPDF},{buildPdf}]=await Promise.all([import('jspdf'),import('@tradethesis/core/report-pdf.mjs')]);buildPdf(jsPDF,data).save(`${s}-report-${data.date}.pdf`);}
  catch(e){setFailed('Could not make the PDF. '+e.message);}
  setMaking(false);
 };
 const signed=n=>n==null?'—':(n>=0?'+':'')+n.toFixed(1)+'%';
 return <Card icon="report" title={s+' report'} meta={data.company+' · '+data.date+' · '+data.source} tone={mood.tone} verdict={<><b>{mood.label}</b><span>Backtest, price, fundamentals and news in one document.</span></>} actions={[['News','/news '+s,'news'],['Day-trade ticket','/trade '+s+' '+data.capital,'trade'],['Insiders','/insiders '+s,'insiders']]} onRun={onRun} busy={busy} note="Past data, paper only. Not investment advice.">
  <button className="download" onClick={download} disabled={making}><Icon name="download" size={19}/><span><b>{making?'Making PDF…':'Download PDF'}</b><small>{s}-report-{data.date}.pdf</small></span></button>
  {failed&&<p className="notice" role="alert">{failed}</p>}
  <Tabs tabs={[['summary','Summary'],['backtest','Backtest'],['price','Price'],['fundamentals','Fundamentals'],['news','News']]} value={tab} onChange={setTab}/>
  {tab==='summary'&&<ul className="signals">{data.summary.map(x=><li key={x.area} className={x.sentiment}><b><i>{moods[x.sentiment][0]}</i>{x.area}</b><span>{x.text}</span></li>)}</ul>}
  {tab==='backtest'&&<><div className="report-table"><table><thead><tr><th>Strategy</th><th>3 years</th><th>Hold</th><th>Last year</th><th>Trades</th></tr></thead><tbody>{tests.rows.map(r=><tr key={r.id}><th>{r.name}</th><td className={r.returnPct<0?'loss':'profit'}>{signed(r.returnPct)}</td><td>{signed(r.holdPct)}</td><td className={r.lastYear<0?'loss':'profit'}>{signed(r.lastYear)}</td><td>{r.trades}</td></tr>)}</tbody></table></div><p className="sk-fine">The top row is picked with hindsight. Check “Last year” before trusting it.</p></>}
  {tab==='price'&&<><dl className="sk-stats">{price.returns.map(([k,v])=><Stat key={k} label={k} value={signed(v)} tone={v<0?'loss':'profit'}/>)}<Stat label="52-week range" value={money(price.low)+' – '+money(price.high)}/><Stat label="Volatility" value={price.volatility.toFixed(0)+'%'} sub="per year"/></dl><Reading items={price.reading} title="Technicals"/></>}
  {tab==='fundamentals'&&(data.fundamentals.items?.length?<><Reading items={data.fundamentals.items} title="Fundamentals"/><details className="full"><summary>Full text and sources</summary><div className="research"><Markdown text={data.fundamentals.markdown}/></div></details></>:<p className="sk-explain">{data.fundamentals.error??'Nothing found.'}</p>)}
  {tab==='news'&&(data.news.items?.length?<Reading items={data.news.items.map(n=>({title:n.title,sentiment:n.sentiment,why:[n.source,n.why].filter(Boolean).join(' · ')}))} title="News"/>:<p className="sk-explain">{data.news.error??'No headlines found.'}</p>)}
 </Card>;
}
function Help({data,onPick}){
 return <Card icon="sparkle" title="Day trader skills" meta="Tap one to fill the message box">
  <div className="help-grid">{Object.entries(data.commands).map(([id,text])=><button key={id} onClick={()=>onPick(id)}><Icon name={id} size={20}/><b>/{id}</b><span>{text}</span></button>)}</div>
 </Card>;
}

export function SkillResult(props){
 const {data}=props;
 if(data.skill==='help')return <Help {...props}/>;
 if(data.skill==='nextday'||data.skill==='plan')return <NextDay {...props}/>;
 if(data.skill==='report')return <Report {...props}/>;
 if(data.skill==='scan')return <Scan {...props}/>;
 if(data.skill==='news')return <News {...props}/>;
 if(data.skill==='analyst'||data.skill==='insiders')return <Research {...props}/>;
 if(data.skill==='alerts')return <Alerts {...props}/>;
 if(data.skill==='broker')return <Broker {...props}/>;
 return <Trade {...props}/>;
}
