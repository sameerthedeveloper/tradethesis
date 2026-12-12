'use client';
// The AI desk: trade plans drawn as price ladders, watched live, with exits on paper.
import {useState} from 'react';
import Icon from './icons';
import Notes from './notes';
import {sizePlan,levelNow,planState} from '@tradethesis/core/optionai.mjs';
import {money,signed,num,tone,short} from './optionkit';

const views=[['auto','You decide'],['up','Up'],['down','Down'],['flat','Range'],['big','Big move']];
const read=()=>{try{return {view:'auto',hold:'expiry',budget:10000,...JSON.parse(localStorage.getItem('algo-nifty-ai'))};}catch{return {view:'auto',hold:'expiry',budget:10000};}};

// Lives in the options screen, so an answer is still there after looking at the chain.
export function useAI(){
 const [choice,setChoice]=useState(read),[busy,setBusy]=useState(''),[error,setError]=useState(''),[plans,setPlans]=useState(null),[advice,setAdvice]=useState(null);
 const change=patch=>{const next={...choice,...patch};setChoice(next);try{localStorage.setItem('algo-nifty-ai',JSON.stringify(next));}catch{}};
 const ask=async(mode,extra)=>{
  if(busy)return;
  setBusy(mode);setError('');
  try{
   const r=await fetch('/api/options/plan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mode,view:choice.view,hold:choice.hold,...extra})}),d=await r.json();
   if(!r.ok)throw Error(d.error);
   if(mode==='exit')setAdvice(d);else setPlans(d);
  }catch(e){setError(e.message);}
  setBusy('');
 };
 return {choice,change,busy,error,plans,advice,ask};
}

// Profit is always up: final target on top, stop at the bottom, the live price sliding between them.
function Ladder({plan,now,lots}){
 const dir=plan.credit?-1:1,span=(plan.t2-plan.stop)*dir||1;
 const at=v=>Math.min(104,Math.max(-4,(v-plan.stop)*dir/span*100));
 const worth=v=>signed((v-plan.entry)*dir*plan.lot*lots);
 const rungs=[['t2','Target 2',plan.t2],['t1','Target 1',plan.t1],['entry','Entry',plan.entry],['stop',plan.trailed?'Stop (at entry)':'Stop loss',plan.stop]]
  .filter(([k,,v])=>!(k==='t1'&&v===plan.t2)&&!(k==='entry'&&plan.trailed));
 // Keep labels from sitting on top of each other.
 let above=Infinity;
 const placed=rungs.map(([k,name,v])=>{const y=Math.min(at(v),above-17);above=y;return {k,name,v,y};});
 const low=Math.min(0,placed.at(-1).y),stretch=y=>(y-low)/(100-low)*100;
 return <div className="nf-ladder">
  <div>
   <i className="gain" style={{bottom:stretch(at(plan.entry))+'%',top:0}}/><i className="pain" style={{bottom:stretch(0)+'%',top:100-stretch(at(plan.entry))+'%'}}/>
   {placed.map(r=><p key={r.k} className={r.k} style={{bottom:stretch(r.y)+'%'}}><span>{r.name}</span><b>{num(r.v)}</b><em>{r.k!=='entry'?worth(r.v):plan.zone[0]===plan.zone[1]?'your price':`${num(plan.zone[0])}–${num(plan.zone[1])}`}</em></p>)}
   {now!==null&&<mark style={{bottom:Math.min(100,Math.max(0,stretch(at(now))))+'%'}}>{num(now)}</mark>}
  </div>
  <small>{plan.credit?'Premium received. Profit as it falls.':'Premium paid. Profit as it rises.'}</small>
 </div>;
}

const Legs=({legs,lots})=><ul className="nf-ai-legs">{legs.map(l=><li key={l.type+l.strike} className={l.side>0?'b':'s'}><b>{l.side>0?'Buy':'Sell'}</b>{l.strike} {l.type}<small>×{l.lots*lots}</small></li>)}</ul>;
const stateWords={stop:'Price is past the stop',t2:'Price is past the final target',t1:'Price is past target 1',zone:'In the entry zone now',between:'Waiting for the entry zone',unknown:'Waiting for prices'};

function Plan({plan,expiry,now,budget,current,onTake,onLoad,onExpiry}){
 const size=sizePlan(plan,budget),state=planState(plan,now),gone=['stop','t1','t2'].includes(state);
 return <article className="nf-plan">
  <header><h3>{plan.name}</h3><span className={'bias '+plan.bias}>{plan.bias}</span><span className="sure" title={plan.confidence+' confidence'}>{[0,1,2].map(i=><i key={i} className={i<=['low','medium','high'].indexOf(plan.confidence)?'on':''}/>)}{plan.confidence}</span></header>
  <Ladder plan={plan} now={now} lots={size.lots}/>
  <div className="nf-plan-text">
   <Legs legs={plan.legs} lots={size.lots}/>
   {plan.entryWhen&&<p className="when"><em>Enter when</em>{plan.entryWhen}</p>}
   {plan.exits.length>0&&<><h4>Exit rules</h4><ol>{plan.exits.map(x=><li key={x}>{x}</li>)}</ol></>}
   {plan.why.length>0&&<><h4>Why</h4><ul>{plan.why.map(x=><li key={x}>{x}</li>)}</ul></>}
   {plan.risks.length>0&&<><h4>What can go wrong</h4><ul className="risk">{plan.risks.map(x=><li key={x}>{x}</li>)}</ul></>}
   <Notes about={plan.name} slugs={['options-position-management']}/>
  </div>
  <footer>
   <dl><div><dt>Lots</dt><dd>{size.lots}</dd></div><div><dt>Loss at stop</dt><dd className="down">{money(size.risk)}</dd></div><div><dt>Gain at target 2</dt><dd className="up">{money(size.reward2)}</dd></div><div><dt>Reward : risk</dt><dd>{num(size.ratio,1)} : 1</dd></div></dl>
   <p className="nf-worst">{Number.isFinite(size.worst)?<>If price jumps past the stop, the most this can lose is <b>{money(size.worst)}</b>.</>:<>If price jumps past the stop, the loss has <b>no limit</b>.</>}</p>
   {size.over&&<p className="nf-warn">Even one lot risks more than your {money(budget)} limit.</p>}
   <div className="go">
    <span className={'nf-state is-'+state}>{current?stateWords[state]:`For the ${short(expiry)} expiry`}</span>
    {current?<><button type="button" onClick={()=>onLoad(plan,size.lots)}>Open on bench</button>
    <button type="button" className="rp-go" disabled={now===null||gone} onClick={()=>onTake(plan,size.lots)}>Paper trade with auto exit</button></>
    :<button type="button" onClick={()=>onExpiry(expiry)}>Show that expiry</button>}
   </div>
  </footer>
 </article>;
}

export default function AIDesk({ai,data,legs,positions,trades,priceOf,onTake,onLoad,onExpiry,onAuto,onExitTrade,onClose}){
 const {choice,change,busy,error,plans,advice}=ai,held=Object.values(positions);
 const waiting={ideas:'Reading the chain and drawing up plans',review:'Working out levels for your trade',exit:'Looking at your open positions'}[busy];
 return <div className="nf-ai">
  <form onSubmit={e=>{e.preventDefault();ai.ask('ideas',{expiry:data.expiry});}}>
   <div className="pick"><span>Where is Nifty going?</span><div role="group">{views.map(([k,v])=><button type="button" key={k} aria-pressed={choice.view===k} onClick={()=>change({view:k})}>{v}</button>)}</div></div>
   <div className="pick"><span>Hold until</span><div role="group">{[['today','Today'],['expiry','Expiry']].map(([k,v])=><button type="button" key={k} aria-pressed={choice.hold===k} onClick={()=>change({hold:k})}>{v}</button>)}</div></div>
   <label className="pick"><span>Most I’ll lose per trade</span><div>₹<input type="number" min={500} step={500} value={choice.budget} onChange={e=>change({budget:Number(e.target.value)})}/></div></label>
   <button type="submit" className="rp-go" disabled={!!busy}>Suggest trades</button>
   <div className="more">
    <button type="button" disabled={!!busy||!legs.length} title={legs.length?'':'Add a trade to the bench first'} onClick={()=>ai.ask('review',{expiry:data.expiry,legs})}>Stop &amp; targets for my bench trade</button>
    <button type="button" disabled={!!busy||!held.length} title={held.length?'':'No open positions'} onClick={()=>ai.ask('exit',{expiry:data.expiry,positions:held})}>When should I exit my positions?</button>
   </div>
  </form>
  <p className="nf-ai-note">AI suggestions for paper practice, not investment advice. It can be wrong.</p>
  {error&&<p className="rp-error" role="alert">{error}</p>}
  {busy&&<div className="nf-ai-wait" role="status"><span><i/><i/><i/><i/><i/></span>{waiting}… usually under a minute.</div>}

  {trades.length>0&&<section><h2>Being watched</h2><div className="nf-watch">{trades.map(t=>{
   const now=levelNow(t,l=>priceOf(t.expiry,l)),net=now===null?null:(now-t.entry)*(t.credit?-1:1)*t.lot*t.lots;
   return <article key={t.id}>
    <header><b>{t.name}</b><em className={tone(net)}>{net===null?'—':signed(net)}</em></header>
    <Ladder plan={t} now={now} lots={t.lots}/>
    <Legs legs={t.legs} lots={t.lots}/>
    <footer><label><input type="checkbox" checked={t.auto} onChange={()=>onAuto(t.id)}/>Auto exit</label><button type="button" disabled={now===null} onClick={()=>onExitTrade(t)}>Exit now</button></footer>
   </article>;})}</div>
   <p className="nf-ai-note">Auto exit works only while this page is open and the market is trading.</p></section>}

  {advice&&<section><h2>Your positions</h2><p className="nf-ai-read">{advice.read}</p>
   <ul className="nf-advice">{advice.advice.map(a=><li key={a.symbol}>
    <span className={'act '+a.action}>{a.action==='tighten'?'Tighten stop':a.action==='exit'?'Exit':'Hold'}</span>
    <div><b>{a.symbol}</b><p>{a.why}</p><small>{a.stop&&<>Stop {num(a.stop)}</>}{a.stop&&a.target&&' · '}{a.target&&<>Target {num(a.target)}</>}</small></div>
    {positions[a.symbol]?<button type="button" onClick={()=>onClose(a.symbol)}>Exit now</button>:<small>Closed</small>}
   </li>)}</ul></section>}

  {plans&&<section><h2>{plans.mode==='review'?'Your trade':'Trade plans'}<small>{plans.by} · {new Date(plans.at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}{plans.simulated?' · on simulated prices':plans.open?'':' · market closed'}</small></h2>
   <p className="nf-ai-read">{plans.read}</p>
   {plans.plans.map((p,i)=><Plan key={plans.at+'-'+i} plan={p} expiry={plans.expiry} current={plans.expiry===data.expiry} now={levelNow(p,l=>priceOf(plans.expiry,l))} budget={choice.budget} onTake={(plan,lots)=>onTake(plan,lots,plans.expiry)} onLoad={onLoad} onExpiry={onExpiry}/>)}
   {!plans.plans.length&&<p className="rp-none">No plan this time.</p>}
   {plans.dropped>0&&<p className="nf-ai-note">{plans.dropped} suggestion(s) hidden because the levels did not add up against live prices.</p>}
  </section>}

  {!plans&&!advice&&!busy&&!trades.length&&<div className="nf-ai-empty"><Icon name="options" size={26}/><p>Ask for trade plans. Each comes with an <b>entry zone</b>, a <b>stop loss</b>, <b>two targets</b> and <b>exit rules</b>, sized to the most you are willing to lose.</p></div>}
 </div>;
}
