'use client';
// The strategy bench: pick a view, see the shape of the trade, then bend time and volatility to test it.
import {useState} from 'react';
import Icon from './icons';
import Notes from './notes';
import {payoff,payoffAt,netGreeks,strategies,buildStrategy,priceOption,chanceOfProfit,yearsLeft,STEP} from '@tradethesis/core/options.mjs';
import {tied} from '@tradethesis/core/replay.mjs';
import {money,signed,num,tone,short} from './optionkit';

const views=[['up','Rises',['call','bullspread','bullput']],['down','Falls',['put','bearspread','bearcall']],['flat','Stays put',['shortstraddle','shortstrangle','condor','butterfly']],['big','Moves a lot',['straddle','strangle']]];

// A thumbnail of a strategy's profit shape.
function Shape({legs}){
 const strikes=legs.map(l=>l.strike),low=Math.min(...strikes)-250,high=Math.max(...strikes)+250;
 const ys=Array.from({length:41},(_,i)=>payoffAt(legs,low+(high-low)*i/40,1)),top=Math.max(...ys,0),bottom=Math.min(...ys,0),y=v=>22-(v-bottom)/(top-bottom||1)*20;
 return <svg viewBox="0 0 40 24" aria-hidden="true"><line x1="0" x2="40" y1={y(0)} y2={y(0)}/><path d={ys.map((v,i)=>(i?'L':'M')+i+' '+y(v).toFixed(1)).join('')}/></svg>;
}

function Payoff({legs,spot,lot,level,onLevel,later}){
 const W=320,H=160;
 const strikes=legs.map(l=>l.strike),low=Math.min(spot*.97,level-100,...strikes.map(s=>s-200)),high=Math.max(spot*1.03,level+100,...strikes.map(s=>s+200));
 const xs=Array.from({length:121},(_,i)=>low+(high-low)*i/120),final=xs.map(x=>payoffAt(legs,x,lot)),then=xs.map(later);
 const top=Math.max(1,...final,...then),bottom=Math.min(-1,...final,...then),pad=(top-bottom)*.08;
 const x=v=>(v-low)/(high-low)*W,y=v=>H-(v-bottom+pad)/(top-bottom+pad*2)*H;
 const path=list=>list.map((v,i)=>(i?'L':'M')+x(xs[i]).toFixed(1)+' '+y(v).toFixed(1)).join(''),area=path(final)+`L${W} ${y(0)}L0 ${y(0)}Z`;
 const move=e=>{if(e.type==='pointermove'&&!e.buttons)return;const r=e.currentTarget.getBoundingClientRect();onLevel(Math.round((low+(high-low)*Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)))/10)*10);};
 return <svg className="nf-curve" viewBox={`0 0 ${W} ${H}`} onPointerDown={move} onPointerMove={move} role="img" aria-label="Profit and loss for each Nifty level. Drag to test a level.">
  <defs><clipPath id="nf-above"><rect width={W} height={Math.max(0,y(0))}/></clipPath><clipPath id="nf-below"><rect y={y(0)} width={W} height={Math.max(0,H-y(0))}/></clipPath></defs>
  <path d={area} className="gain" clipPath="url(#nf-above)"/><path d={area} className="pain" clipPath="url(#nf-below)"/>
  <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="zero"/>
  <path d={path(then)} className="today"/><path d={path(final)} className="final"/>
  <line x1={x(spot)} x2={x(spot)} y1={0} y2={H} className="spot"/>
  <line x1={x(level)} x2={x(level)} y1={0} y2={H} className="cursor"/><circle cx={x(level)} cy={y(payoffAt(legs,level,lot))} r={4}/>
 </svg>;
}

// Where it makes money, said in words.
function sentence(legs,result,lot,expiry){
 const b=result.breakevens,wins=v=>payoffAt(legs,v,lot)>0,day=short(expiry);
 if(!b.length)return null;
 if(b.length===1)return `Makes money if Nifty ends ${wins(b[0]+100)?'above':'below'} ${num(b[0],0)} on ${day}.`;
 if(b.length===2)return `Makes money if Nifty ends ${wins((b[0]+b[1])/2)?'between':'outside'} ${num(b[0],0)} and ${num(b[1],0)} on ${day}.`;
 return `Breaks even at ${b.map(v=>num(v,0)).join(', ')}.`;
}

export default function Bench({legs,setLegs,data,stats,level,onLevel,onPlace,onAsk,asking,message}){
 const {rows,spot,lot,expiry}=data,[view,setView]=useState('up'),[days,setDays]=useState(0),[shift,setShift]=useState(0);
 const result=payoff(legs,lot)??{maxProfit:0,maxLoss:0,breakevens:[],premium:0},greek=netGreeks(legs,rows,lot),years=yearsLeft(expiry),left=Math.max(0,Math.ceil(years*365));
 const passed=Math.min(days,left);
 const later=x=>legs.reduce((sum,l)=>{const iv=Math.max(1,(rows.find(r=>r.strike===l.strike)?.[l.type]?.iv||stats.iv||13)+shift)/100;return sum+l.side*(priceOption(l.type,x,l.strike,Math.max(years-passed/365,1e-6),iv).price-l.price)*l.lots*lot;},0);
 const odds=chanceOfProfit(legs,spot,years,(stats.iv||13)/100,lot);
 const needed=tied(Object.fromEntries(legs.map((l,i)=>[i,{qty:l.side*l.lots*lot,avg:l.price,kind:'option',type:l.type,strike:l.strike,expiry}])));
 const change=(i,patch)=>setLegs(legs.map((l,k)=>k===i?{...l,...patch}:l));
 const step=(i,n)=>{const l=legs[i],strike=l.strike+n*STEP,price=rows.find(r=>r.strike===strike)?.[l.type]?.ltp;if(price>0&&!legs.some(o=>o.type===l.type&&o.strike===strike))change(i,{strike,price});};
 const size=n=>setLegs(legs.map(l=>({...l,lots:Math.min(50,Math.max(1,l.lots+n))})));
 const loss=Number.isFinite(result.maxLoss)?Math.abs(result.maxLoss):Infinity,gain=result.maxProfit;
 const share=Number.isFinite(loss)&&Number.isFinite(gain)&&loss+gain>0?gain/(gain+loss)*100:null;
 const shapes=views.find(v=>v[0]===view)[2].map(id=>({...strategies.find(s=>s.id===id),legs:buildStrategy(id,rows,stats.atm)})).filter(s=>s.legs);
 return <aside className="nf-bench" aria-label="Strategy bench">
  <header><h2>Strategy bench</h2>{legs.length>0&&<button type="button" onClick={()=>setLegs([])}>Clear</button>}</header>
  <div className="nf-view"><span>I think Nifty…</span><div role="group" aria-label="Your view">{views.map(([k,name])=><button type="button" key={k} aria-pressed={view===k} onClick={()=>setView(k)}>{name}</button>)}</div></div>
  <div className="nf-cards">{shapes.map(s=><button type="button" key={s.id} onClick={()=>setLegs(s.legs)}><Shape legs={s.legs}/><b>{s.name}</b></button>)}</div>
  {!legs.length?<p className="nf-empty">Choose a shape above, or press <b>B</b> (buy) or <b>S</b> (sell) beside any price in the chain. Nothing here uses real money.</p>:null}
  {!legs.length?<Notes label="New to options?" slugs={['options-basics','implied-volatility','nifty-fo-strategies-and-sebi-data']}/>:<>
   <ul className="nf-legs">{legs.map((l,i)=><li key={l.type+l.strike}>
    <button type="button" className={l.side>0?'b':'s'} onClick={()=>change(i,{side:-l.side})} title="Switch between buy and sell">{l.side>0?'Buy':'Sell'}</button>
    <span className="nf-strike"><button type="button" aria-label="Lower strike" onClick={()=>step(i,-1)}>‹</button><b>{l.strike} {l.type}</b><button type="button" aria-label="Higher strike" onClick={()=>step(i,1)}>›</button></span>
    <input type="number" min={1} max={50} aria-label={`Lots of ${l.strike} ${l.type}`} value={l.lots} onChange={e=>change(i,{lots:Math.min(50,Math.max(1,Math.floor(Number(e.target.value))||1))})}/>
    <em>{num(l.price)}</em>
    <button type="button" aria-label="Remove" onClick={()=>setLegs(legs.filter((_,k)=>k!==i))}><Icon name="close" size={11}/></button>
   </li>)}</ul>
   <div className="nf-size"><span>Size of the whole trade</span><button type="button" aria-label="One lot less" onClick={()=>size(-1)}>−</button><button type="button" aria-label="One lot more" onClick={()=>size(1)}>+</button></div>
   <button type="button" className="nf-askai" disabled={asking} onClick={onAsk}>Ask AI for stop loss, targets and exit</button>
   <p className="nf-says">{sentence(legs,result,lot,expiry)}</p>
   <div className="nf-odds"><div><dt>Chance of any profit</dt><b>{odds==null?'—':Math.round(odds*100)+'%'}</b></div><span><i style={{width:(odds??0)*100+'%'}}/></span><small>Estimated from today’s volatility. Not a forecast.</small></div>
   <div className="nf-reward">
    <div><span>Most you can make<b className="up">{Number.isFinite(gain)?money(gain):'No limit'}</b></span><span>Most you can lose<b className="down">{Number.isFinite(loss)?money(loss):'No limit'}</b></span></div>
    {share!=null&&<p><i style={{width:share+'%'}}/></p>}
   </div>
   {!Number.isFinite(loss)&&<p className="nf-warn">This position has no limit on its loss.</p>}
   <figure className="nf-payoff">
    <Payoff legs={legs} spot={spot} lot={lot} level={level} onLevel={onLevel} later={later}/>
    <figcaption><span>Solid line: at expiry</span><span>Dashed: your test day</span></figcaption>
   </figure>
   <fieldset className="nf-whatif"><legend>What if…</legend>
    <label><span>Nifty is at <b>{num(level,0)}</b></span><input type="range" min={Math.round(spot*.95/10)*10} max={Math.round(spot*1.05/10)*10} step={10} value={level} onChange={e=>onLevel(Number(e.target.value))}/></label>
    <label><span><b>{passed}</b> of {left} days pass</span><input type="range" min={0} max={left} value={passed} onChange={e=>setDays(Number(e.target.value))}/></label>
    <label><span>Volatility <b>{shift>0?'+':''}{shift}%</b></span><input type="range" min={-6} max={6} step={1} value={shift} onChange={e=>setShift(Number(e.target.value))}/></label>
    <p><span>On that day<b className={tone(later(level))}>{signed(later(level))}</b></span><span>At expiry<b className={tone(payoffAt(legs,level,lot))}>{signed(payoffAt(legs,level,lot))}</b></span></p>
   </fieldset>
   <dl className="nf-greeks">{[['Delta',greek.delta,1,'₹ for each point Nifty rises'],['Theta',greek.theta,0,'₹ for each day that passes'],['Vega',greek.vega,0,'₹ for each 1% rise in volatility']].map(([k,v,d,why])=><div key={k}><dt>{k}</dt><dd>{num(v,d)}</dd><small>{why}</small></div>)}</dl>
   <Notes about={shapes.map(s=>s.name).join(' ')} slugs={['options-greeks','options-payoff-formulas-reference']} max={4}/>
   <div className="nf-place">
    <p><span>{result.premium>=0?'You receive':'You pay'} <b>{money(Math.abs(result.premium))}</b></span><span>Money set aside <b>≈ {money(needed)}</b></span></p>
    <button type="button" className="rp-go" onClick={onPlace}>Place paper trade</button>
   </div>
  </>}
  {message&&<p className="rp-error" role="status">{message}</p>}
 </aside>;
}
