'use client';
// The whole chain on one ruler: where open interest sits, how far prices expect Nifty to travel, and a handle for your own guess.
import {num,short} from './optionkit';

export default function RangeMap({stats,spot,expiry,level,onLevel}){
 const reach=Math.max(stats.move*2.2,spot*.02),low=Math.round((spot-reach)/50)*50,high=Math.round((spot+reach)/50)*50;
 const at=v=>Math.min(100,Math.max(0,(v-low)/(high-low)*100));
 const flags=[['floor','Put wall',stats.support,'Most put contracts are open here. It often behaves like a floor.'],['pain','Max pain',stats.maxPain,'At expiry here, option buyers collect the least.'],['ceil','Call wall',stats.resistance,'Most call contracts are open here. It often behaves like a ceiling.']].filter(f=>f[2]!=null);
 const gap=level-spot,mood=stats.pcr==null?'':stats.pcr>1.15?'more puts than calls are open':stats.pcr<.85?'more calls than puts are open':'calls and puts are about even';
 return <section className="nf-map" aria-label="Where the market expects Nifty">
  <p>By <b>{short(expiry)}</b>, option prices allow for Nifty between <b>{num(spot-stats.move,0)}</b> and <b>{num(spot+stats.move,0)}</b>{mood&&<>; {mood}</>}.</p>
  <div className="nf-ruler">
   <div className="nf-band" style={{left:at(spot-stats.move)+'%',width:at(spot+stats.move)-at(spot-stats.move)+'%'}}/>
   {flags.map(([k,name,v,why])=><button type="button" key={k} className={'nf-flag '+k+(v<low?' off-left':v>high?' off-right':'')} style={{left:at(v)+'%'}} title={why} onClick={()=>onLevel(v)}>{v<low?'‹ ':''}{name} <b>{v}</b>{v>high?' ›':''}</button>)}
   <i className="nf-now" style={{left:at(spot)+'%'}}/>
   <input type="range" min={low} max={high} step={10} value={Math.min(high,Math.max(low,level))} onChange={e=>onLevel(Number(e.target.value))} aria-label="Your guess for Nifty at expiry"/>
   <span className="lo">{num(low,0)}</span><span className="hi">{num(high,0)}</span>
  </div>
  <output>Your guess <b>{num(level,0)}</b><small>{Math.abs(gap)<5?'where it is now':`${gap>0?'+':'−'}${num(Math.abs(gap),0)} from now`}</small>{Math.abs(gap)>=5&&<button type="button" onClick={()=>onLevel(null)}>Reset</button>}</output>
 </section>;
}
