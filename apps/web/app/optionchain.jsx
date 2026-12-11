'use client';
// The option chain, drawn as a chart: open interest grows out of the strike column, calls to the left and puts to the right.
import {Fragment,useEffect,useRef,useState} from 'react';
import {yearsLeft,chanceOfProfit,STEP} from '@tradethesis/core/options.mjs';
import {money,num,compact} from './optionkit';

function useMedia(query){
 const [hit,setHit]=useState(()=>window.matchMedia(query).matches);
 useEffect(()=>{const m=window.matchMedia(query),on=()=>setHit(m.matches);on();m.addEventListener('change',on);return()=>m.removeEventListener('change',on);},[query]);
 return hit;
}

// Flashes green or red when a new quote moves the price.
function Price({value}){
 const last=useRef(value),[flash,setFlash]=useState('');
 useEffect(()=>{if(value!==last.current){setFlash(value>last.current?'rise':'fall');last.current=value;}},[value]);
 return <b key={value} className={flash}>{num(value)}</b>;
}

function Explain({pick,spot,lot,expiry,iv}){
 if(!pick)return <p className="nf-explain idle">Point at any price to see what that contract means in plain words.</p>;
 const {strike,type,ltp}=pick,call=type==='CE',even=call?strike+ltp:strike-ltp,cost=ltp*lot;
 const odds=chanceOfProfit([{type,strike,side:1,lots:1,price:ltp}],spot,yearsLeft(expiry),(iv||13)/100,lot);
 return <p className="nf-explain"><b>{strike} {call?'call':'put'}</b><span><em>Buyer</em> pays {money(cost)} a lot, profits if Nifty ends {call?'above':'below'} <strong>{num(even,0)}</strong> (about {Math.round(odds*100)}% odds), and can lose all of it.</span><span><em>Seller</em> receives {money(cost)}, keeps it about {Math.round((1-odds)*100)}% of the time, and has {call?'no limit on the loss':'a very large possible loss'}.</span></p>;
}

export default function Chain({rows,stats,spot,greeks,onAdd,legs,level,lot,expiry}){
 const [pick,setPick]=useState(null),[away,setAway]=useState(false),guess=Math.round(level/STEP)*STEP;
 const body=useRef(null),shown=rows.filter(r=>Math.abs(r.strike-stats.atm)<=STEP*15);
 const most=Math.max(1,...shown.flatMap(r=>[r.CE?.oi??0,r.PE?.oi??0]));
 const total=type=>shown.reduce((sum,r)=>sum+(r[type]?.oi??0),0);
 // Only the table scrolls; scrollIntoView would drag the whole page on a phone.
 const middle=()=>{const box=body.current,row=box?.querySelector('.atm');return row?row.offsetTop-box.clientHeight/2:0;};
 useEffect(()=>{if(body.current)body.current.scrollTop=middle();},[]);
 // A phone has room for open interest and price on each side; a small window also fits delta.
 const narrow=useMedia('(max-width:700px)'),medium=useMedia('(max-width:1320px)');
 const cols=narrow?[]:greeks?[['theta','Theta',v=>num(v,1)],['vega','Vega',v=>num(v,1)],['gamma','Gamma',v=>num(v,4)],['delta','Delta',v=>num(v,2)]]:[['volume','Volume',compact],['iv','IV',v=>num(v,1)],['delta','Delta',v=>num(v,2)]].slice(medium?2:0);
 const side=(r,type)=>{
  const q=r[type],held=legs.find(l=>l.strike===r.strike&&l.type===type),call=type==='CE';
  const itm=(call?r.strike<spot:r.strike>spot)?' itm':'',wall=r.strike===(call?stats.resistance:stats.support);
  const show=()=>q?.ltp>0&&setPick({strike:r.strike,type,ltp:q.ltp});
  const parts=[
   ...cols.map(([k,,f])=><td key={k} className={'dim'+itm}>{f(q?.[k])}</td>),
   <td key="ltp" className={'ltp '+type+itm+(held?held.side>0?' bought':' sold':'')} onPointerEnter={show} onFocus={show} onClick={show}><div>
    {q?.ltp>0&&<span><button type="button" className="b" aria-pressed={held?.side===1} aria-label={`Buy ${r.strike} ${type}`} onClick={()=>onAdd(r.strike,type,1,q.ltp)}>B</button><button type="button" className="s" aria-pressed={held?.side===-1} aria-label={`Sell ${r.strike} ${type}`} onClick={()=>onAdd(r.strike,type,-1,q.ltp)}>S</button></span>}
    <Price value={q?.ltp}/>
   </div></td>,
   <td key="oi" className={'oi '+type+(wall?' wall':'')} title={wall?`Most ${call?'call':'put'} contracts are open at ${r.strike}`:undefined}><div><i style={{width:`calc((100% - 52px) * ${(q?.oi??0)/most})`}}/><span>{compact(q?.oi)}</span></div></td>
  ];
  // Puts mirror calls, so both sets of bars start at the strike.
  return call?parts:parts.reverse();
 };
 const heads=[...cols.map(c=>c[1]),'Price','Open interest'];
 return <><div className="nf-chain-wrap">
  <div className="nf-chain" ref={body} onScroll={e=>setAway(Math.abs(e.currentTarget.scrollTop-middle())>e.currentTarget.clientHeight/2)}><table>
   <thead>
    <tr className="sides"><th colSpan={heads.length}><b>Calls</b><small>{compact(total('CE'))} open</small></th><th/><th colSpan={heads.length}><b>Puts</b><small>{compact(total('PE'))} open</small></th></tr>
    <tr>{heads.map(h=><th key={h} className={h==='Open interest'?'oi CE':''}>{h}</th>)}<th className="spine">Strike</th>{heads.toReversed().map(h=><th key={h} className={h==='Open interest'?'oi PE':''}>{h}</th>)}</tr>
   </thead>
   <tbody>{shown.map((r,i)=><Fragment key={r.strike}>
    {i>0&&shown[i-1].strike<spot&&r.strike>=spot&&<tr className="nf-spot"><td colSpan={heads.length*2+1}><span>{num(spot)}</span></td></tr>}
    <tr className={[r.strike===stats.atm&&'atm',r.strike===guess&&guess!==stats.atm&&'guess',Math.abs(r.strike-spot)<=stats.move&&'likely',r.strike%500===0&&'round'].filter(Boolean).join(' ')}>{side(r,'CE')}<th scope="row" className="spine"><span>{r.strike}</span></th>{side(r,'PE')}</tr>
   </Fragment>)}</tbody>
  </table></div>
  {away&&<button type="button" className="nf-back" onClick={()=>body.current.scrollTo({top:middle(),behavior:'smooth'})}>Back to {num(spot,0)}</button>}
 </div><Explain pick={pick} spot={spot} lot={lot} expiry={expiry} iv={stats.iv}/></>;
}
