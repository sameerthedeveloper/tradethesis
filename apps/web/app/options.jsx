'use client';
// Nifty options: the live chain, a strategy bench with its payoff drawn, and a paper account.
import {useEffect,useMemo,useState} from 'react';
import Bench from './optionbench';
import Chain from './optionchain';
import RangeMap from './rangemap';
import AIDesk,{useAI} from './optionai';
import {watchTrade,levelNow} from '@tradethesis/core/optionai.mjs';
import {money,signed,num,compact,tone,short} from './optionkit';
import {chainStats,expiryTime,intrinsic,STEP} from '@tradethesis/core/options.mjs';
import {newAccount,place,close,scorecard,realised,openProfit,free} from '@tradethesis/core/replay.mjs';
import './practice.css';

const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const contract=(expiry,strike,type)=>`NIFTY ${short(expiry)} ${strike} ${type}`;
const CASH=500000;

function useChain(expiry,active){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  if(!active)return;
  let on=true,timer;
  const load=async()=>{
   if(!document.hidden)try{
    const r=await fetch('/api/options'+(expiry?'?expiry='+expiry:'')),d=await r.json();
    if(!r.ok)throw Error(d.error);
    if(on){setData(d);setError('');}
   }catch(e){if(on)setError(e.message);}
   if(on)timer=setTimeout(load,5000);
  };
  load();return()=>{on=false;clearTimeout(timer);};
 },[expiry,active]);
 return {data:data&&(!expiry||data.expiry===expiry)?data:null,error};
}

function Interest({rows,stats,spot}){
 const shown=rows.filter(r=>Math.abs(r.strike-stats.atm)<=STEP*12),most=Math.max(1,...shown.flatMap(r=>[r.CE?.oi??0,r.PE?.oi??0]));
 return <div className="nf-oi">
  <p>Where contracts are piled up. A tall call bar often acts as a ceiling, a tall put bar as a floor.</p>
  <div className="nf-legend"><span className="ce">Call OI</span><span className="pe">Put OI</span></div>
  <div className="nf-bars">{shown.map(r=><div key={r.strike} className={r.strike===stats.atm?'atm':''} title={`${r.strike}: calls ${compact(r.CE?.oi)}, puts ${compact(r.PE?.oi)}`}>
   <span><i className="ce" style={{height:(r.CE?.oi??0)/most*100+'%'}}/><i className="pe" style={{height:(r.PE?.oi??0)/most*100+'%'}}/></span><small>{r.strike}</small>
  </div>)}</div>
  <dl><div><dt>Most call OI (ceiling)</dt><dd>{stats.resistance??'—'}</dd></div><div><dt>Index now</dt><dd>{num(spot,0)}</dd></div><div><dt>Most put OI (floor)</dt><dd>{stats.support??'—'}</dd></div></dl>
 </div>;
}

function Account({account,prices,onClose,onCloseAll,onReset}){
 const held=Object.values(account.positions),open=openProfit(account,prices),card=scorecard(account);
 return <div className="nf-account">
  <dl className="nf-totals"><div><dt>Open P&amp;L</dt><dd className={tone(open)}>{signed(open)}</dd></div><div><dt>Booked</dt><dd className={tone(realised(account))}>{signed(realised(account))}</dd></div><div><dt>Free money</dt><dd>{money(free(account))}</dd></div><div><dt>Win rate</dt><dd>{card.winRate==null?'—':card.winRate.toFixed(0)+'%'}</dd></div></dl>
  <header><h3>Open positions</h3>{held.length>1&&<button type="button" onClick={onCloseAll}>Close all</button>}</header>
  {held.length?<table><thead><tr><th>Contract</th><th>Qty</th><th>Entry</th><th>Now</th><th>P&amp;L</th><th/></tr></thead><tbody>{held.map(p=>{const price=prices[p.symbol],net=price==null?null:(price-p.avg)*p.qty;return <tr key={p.symbol}><th scope="row">{p.symbol}</th><td>{p.qty>0?'+':'−'}{Math.abs(p.qty)}</td><td>{num(p.avg)}</td><td>{num(price)}</td><td className={tone(net)}>{net==null?'—':signed(net)}</td><td><button type="button" onClick={()=>onClose(p.symbol)} disabled={price==null}>Close</button></td></tr>;})}</tbody></table>:<p className="rp-none">No open option positions. Build a trade on the bench.</p>}
  {account.trades.length>0&&<><header><h3>Closed trades</h3><span>{card.count} trades · charges {money(card.fees)}</span></header>
   <table><thead><tr><th>Contract</th><th>Side</th><th>Entry</th><th>Exit</th><th>Why</th><th>Net</th></tr></thead><tbody>{account.trades.toReversed().map(t=><tr key={t.id}><th scope="row">{t.symbol}</th><td>{t.side}</td><td>{num(t.entry)}</td><td>{num(t.exit)}</td><td>{t.why}</td><td className={tone(t.net)}>{signed(t.net)}</td></tr>)}</tbody></table></>}
  <button type="button" className="nf-reset" onClick={onReset}>Reset paper account</button>
 </div>;
}

export default function Options({active}){
 const [expiry,setExpiry]=useState(''),[tab,setTab]=useState('chain'),[greeks,setGreeks]=useState(false),[legs,setLegs]=useState([]),[message,setMessage]=useState(''),[target,setTarget]=useState(null);
 const [account,setAccount]=useState(()=>read('algo-nifty-paper',newAccount(CASH)));
 const [prices,setPrices]=useState({});
 const ai=useAI();
 // Trades taken from an AI plan, with the levels to watch.
 const [trades,setTrades]=useState(()=>read('algo-nifty-watch',[])),[notice,setNotice]=useState('');
 useEffect(()=>write('algo-nifty-watch',trades),[trades]);
 const priceOf=(e,l)=>prices[contract(e,l.strike,l.type)];
 const exitTrade=(account,t,why)=>t.legs.reduce((a,l)=>{const s=contract(t.expiry,l.strike,l.type);return a.positions[s]&&prices[s]!=null?close(a,s,prices[s],Math.floor(Date.now()/1000),why):a;},account);
 const {data,error}=useChain(expiry,active);
 useEffect(()=>write('algo-nifty-paper',account),[account]);
 const stats=useMemo(()=>data&&chainStats(data.rows,data.spot),[data]);
 // Keep the bench priced at the latest quotes.
 useEffect(()=>{
  if(!data)return;
  setLegs(l=>l.map(x=>{const price=data.rows.find(r=>r.strike===x.strike)?.[x.type]?.ltp;return price>0?{...x,price}:x;}));
  setPrices(p=>{const next={...p};for(const r of data.rows)for(const type of ['CE','PE'])if(r[type]?.ltp!=null)next[contract(data.expiry,r.strike,type)]=r[type].ltp;return next;});
 },[data]);
 // Positions in other expiries still need a price.
 const others=[...new Set(Object.values(account.positions).map(p=>p.expiry))].filter(e=>e!==data?.expiry&&expiryTime(e)>Date.now()).join();
 useEffect(()=>{
  if(!active||!others)return;
  let on=true;
  const load=async()=>{for(const e of others.split(','))try{const d=await (await fetch('/api/options?expiry='+e)).json();if(on&&d.expiry===e)setPrices(p=>{const next={...p};for(const r of d.rows)for(const type of ['CE','PE'])if(r[type]?.ltp!=null)next[contract(e,r.strike,type)]=r[type].ltp;return next;});}catch{}};
  load();const t=setInterval(load,15000);return()=>{on=false;clearInterval(t);};
 },[others,active]);
 // Expired contracts are settled at what they were worth.
 useEffect(()=>{
  if(!data)return;
  setAccount(a=>Object.values(a.positions).filter(p=>expiryTime(p.expiry)<Date.now()).reduce((s,p)=>close(s,p.symbol,intrinsic(p.type,data.spot,p.strike),Date.now()/1000,'expired'),a));
 },[data]);
 // Watch each AI trade: move the stop up after target 1, and close it at the stop or final target.
 useEffect(()=>{
  if(!data||!trades.length)return;
  let next=account,changed=false;
  const kept=trades.flatMap(t=>{
   if(!t.legs.some(l=>next.positions[contract(t.expiry,l.strike,l.type)])){changed=true;return [];}
   if(!data.open&&!data.simulated)return [t];
   const seen=watchTrade(t,l=>priceOf(t.expiry,l));
   if(seen.exit&&t.auto){next=exitTrade(next,t,seen.exit);changed=true;setNotice(`${t.name}: closed at ${seen.exit}.`);return [];}
   if(seen.trade!==t){changed=true;setNotice(`${t.name}: target 1 reached, stop moved to entry.`);}
   return [seen.trade];
  });
  if(changed){setTrades(kept);setAccount(next);}
 },[prices]);
 // Changing expiry starts a fresh bench: its prices belong to the old one.
 const pickExpiry=e=>{setExpiry(e);setLegs([]);setMessage('');setTarget(null);};
 const level=target??Math.round((data?.spot??0)/10)*10;
 const add=(strike,type,side,price)=>{
  setMessage('');
  setLegs(l=>{
   const at=l.findIndex(x=>x.strike===strike&&x.type===type);
   if(at<0)return [...l,{strike,type,side,lots:1,price}].slice(-6);
   return l[at].side===side?l.filter((_,i)=>i!==at):l.map((x,i)=>i===at?{...x,side,price}:x);
  });
 };
 const placeAll=()=>{
  try{
   const time=Math.floor(Date.now()/1000);
   // Bought legs go first, so a hedge is in place before anything is sold.
   const next=[...legs].sort((a,b)=>b.side-a.side).reduce((s,l)=>place(s,{symbol:contract(data.expiry,l.strike,l.type),side:l.side>0?'buy':'sell',qty:l.lots*data.lot,kind:'option',strike:l.strike,type:l.type,expiry:data.expiry},{close:l.price,time}),account);
   setAccount(next);setLegs([]);setTab('paper');setMessage('');
  }catch(e){setMessage(e.message);}
 };
 // Opens an AI plan on paper at the current prices and starts watching it.
 const take=(plan,lots,e)=>{
  try{
   const time=Math.floor(Date.now()/1000),entry=levelNow(plan,l=>priceOf(e,l));
   if(entry===null)throw Error('Waiting for prices.');
   if(plan.legs.some(l=>account.positions[contract(e,l.strike,l.type)]))throw Error('You already hold one of these contracts. Close it first.');
   const next=[...plan.legs].sort((a,b)=>b.side-a.side).reduce((s,l)=>place(s,{symbol:contract(e,l.strike,l.type),side:l.side>0?'buy':'sell',qty:l.lots*lots*plan.lot,kind:'option',strike:l.strike,type:l.type,expiry:e},{close:priceOf(e,l),time}),account);
   setAccount(next);setTrades(t=>[...t,{...plan,id:Date.now(),expiry:e,lots,entry,zone:[entry,entry],auto:true,trailed:false}]);
   setNotice(`${plan.name}: opened on paper. Watching stop and targets.`);setMessage('');
  }catch(err){setNotice(err.message);}
 };
 const load=(plan,lots)=>setLegs(plan.legs.map(l=>({...l,lots:l.lots*lots})));
 const closeOne=s=>prices[s]!=null&&setAccount(a=>close(a,s,prices[s],Math.floor(Date.now()/1000)));
 const held=Object.keys(account.positions).length;
 return <div className="nf">
  <div className="nf-top">
   <div className="nf-index"><small>Nifty 50</small><b>{data?num(data.spot):'—'}</b>{data?.changePct!=null&&<em className={tone(data.changePct)}>{data.changePct>=0?'▲':'▼'} {Math.abs(data.changePct).toFixed(2)}%</em>}<span className={data?.simulated?'sim':data?.open?'live':''}>{!data?'Connecting':data.simulated?'Simulated':data.open?'Live':'Market closed'}</span></div>
   <dl>{[['At-the-money IV',stats?.iv!=null?num(stats.iv,1)+'%':'—','How much movement option prices assume, per year'],['Put/call ratio',stats?.pcr!=null?num(stats.pcr):'—','Put open interest divided by call open interest'],['Max pain',stats?.maxPain??'—','The expiry level where option buyers collect the least'],['Priced-in move',stats?'±'+num(stats.move,0):'—','At-the-money call plus put']].map(([k,v,why])=><div key={k} title={why}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </div>
  <div className="nf-expiries" role="group" aria-label="Expiry">{(data?.expiries??[]).slice(0,8).map(e=><button type="button" key={e} aria-pressed={data.expiry===e} onClick={()=>pickExpiry(e)}>{short(e)}</button>)}{data&&<span>Lot {data.lot} · {Math.max(0,Math.ceil((expiryTime(data.expiry)-Date.now())/86400000))} day(s) left</span>}</div>
  {error&&<p className="rp-error" role="alert">{error}</p>}
  {data?.simulated&&<p className="nf-demo">Demo mode: these prices are calculated, not traded. Add Groww keys for the real chain.</p>}
  {data&&stats&&<RangeMap stats={stats} spot={data.spot} expiry={data.expiry} level={level} onLevel={setTarget}/>}
  <div className="nf-body">
   <section className="nf-main">
    <div className="nf-tabs" role="tablist">{[['chain','Option chain'],['ai','AI desk'+(trades.length?` (${trades.length})`:'')],['oi','Open interest'],['paper','Paper account'+(held?` (${held})`:'')]].map(([k,v])=><button type="button" role="tab" key={k} aria-selected={tab===k} onClick={()=>setTab(k)}>{v}</button>)}
     {tab==='chain'&&<label className="nf-more"><input type="checkbox" checked={greeks} onChange={e=>setGreeks(e.target.checked)}/>All Greeks</label>}</div>
    {notice&&<p className="nf-notice" role="status">{notice}<button type="button" onClick={()=>setNotice('')}>Dismiss</button></p>}
    {tab==='paper'?<Account account={account} prices={prices} onClose={s=>setAccount(close(account,s,prices[s],Math.floor(Date.now()/1000)))} onCloseAll={()=>setAccount(Object.keys(account.positions).reduce((a,s)=>prices[s]!=null?close(a,s,prices[s],Math.floor(Date.now()/1000)):a,account))} onReset={()=>window.confirm('Reset the options paper account to ₹5,00,000?')&&(setAccount(newAccount(CASH)),setTrades([]))}/>
    :!data||!stats?<p className="nf-loading">{error?'No chain to show.':'Loading the option chain…'}</p>
    :tab==='ai'?<AIDesk ai={ai} data={data} legs={legs} positions={account.positions} trades={trades} priceOf={priceOf} onTake={take} onLoad={load} onExpiry={pickExpiry}
     onAuto={id=>setTrades(l=>l.map(t=>t.id===id?{...t,auto:!t.auto}:t))} onExitTrade={t=>{setAccount(a=>exitTrade(a,t,'manual exit'));setTrades(l=>l.filter(x=>x.id!==t.id));}} onClose={closeOne}/>
    :tab==='oi'?<Interest rows={data.rows} stats={stats} spot={data.spot}/>
    :<Chain key={data.expiry} rows={data.rows} stats={stats} spot={data.spot} greeks={greeks} onAdd={add} legs={legs} level={level} lot={data.lot} expiry={data.expiry}/>}
   </section>
   {data&&stats&&<Bench legs={legs} setLegs={setLegs} data={data} stats={stats} level={level} onLevel={setTarget} onPlace={placeAll} message={message} asking={!!ai.busy} onAsk={()=>{setTab('ai');ai.ask('review',{expiry:data.expiry,legs});}}/>}
  </div>
 </div>;
}
