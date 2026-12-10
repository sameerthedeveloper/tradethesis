'use client';
// A working miniature of the app: three ideas, tested for real on one made-up price series.
import {useState} from 'react';

const prices=(()=>{let seed=11,p=100;const rand=()=>(seed=(seed*48271)%2147483647)/2147483647;
 return Array.from({length:160},(_,i)=>(p*=1+(rand()-.5)*.042+Math.sin(i/17)*.006));})();
const average=(i,n)=>prices.slice(i-n+1,i+1).reduce((a,b)=>a+b,0)/n;
const ideas={
 breakout:{label:'Buy new highs',text:'Buy when price beats its 20-day high. Sell when it breaks its 10-day low.',buy:i=>prices[i]>Math.max(...prices.slice(i-20,i)),sell:i=>prices[i]<Math.min(...prices.slice(i-10,i))},
 dip:{label:'Buy the dip',text:'Buy when price falls 4% under its 20-day average. Sell when it climbs back.',buy:i=>prices[i]<average(i,20)*.96,sell:i=>prices[i]>average(i,20)},
 trend:{label:'Follow the trend',text:'Buy when the 8-day average crosses above the 25-day. Sell when it crosses back.',buy:i=>average(i,8)>average(i,25),sell:i=>average(i,8)<average(i,25)}
};
function test({buy,sell}){
 const trades=[];let open=null;
 for(let i=30;i<prices.length;i++){
  if(open===null&&buy(i))open=i;
  else if(open!==null&&(sell(i)||i===prices.length-1)){trades.push({from:open,to:i,gain:prices[i]/prices[open]-1-.002});open=null;}
 }
 return {trades,total:(trades.reduce((v,t)=>v*(1+t.gain),1)-1)*100,wins:trades.filter(t=>t.gain>0).length,hold:(prices.at(-1)/prices[30]-1)*100};
}
const low=Math.min(...prices),high=Math.max(...prices);
const x=i=>(i/(prices.length-1))*800,y=p=>250-((p-low)/(high-low))*230;
const path=(from,to)=>prices.slice(from,to+1).map((p,i)=>(i?'L':'M')+x(from+i).toFixed(1)+' '+y(p).toFixed(1)).join('');
const signed=n=>(n>=0?'+':'−')+Math.abs(n).toFixed(1)+'%';

export default function ThesisDemo(){
 const [key,setKey]=useState('breakout');
 const idea=ideas[key],r=test(idea),beat=r.total>r.hold;
 return <section id="try" className="demo">
  <div className="demo-tabs" role="group" aria-label="Pick an idea to test">{Object.entries(ideas).map(([k,v])=><button key={k} type="button" aria-pressed={k===key} onClick={()=>setKey(k)}>{v.label}</button>)}</div>
  <p className="demo-rule">{idea.text}</p>
  <svg key={key} viewBox="0 0 800 270" role="img" aria-label={'Price line with the periods held by the '+idea.label+' rule'}>
   <path className="line" d={path(0,prices.length-1)}/>
   {r.trades.map((t,i)=><g key={i} className={t.gain>0?'win':'lose'} style={{'--d':.5+i*.12+'s'}}><path d={path(t.from,t.to)}/><circle cx={x(t.from)} cy={y(prices[t.from])} r="4.5"/></g>)}
  </svg>
  <dl>
   <div><dt>This idea</dt><dd className={r.total<0?'down':'up'}>{signed(r.total)}</dd></div>
   <div><dt>Just holding</dt><dd className={r.hold<0?'down':'up'}>{signed(r.hold)}</dd></div>
   <div><dt>Trades won</dt><dd>{r.wins} of {r.trades.length}</dd></div>
   <div className="verdict"><dt>Verdict</dt><dd>{r.total<0?'Lost money':beat?'Beat holding':'Holding did better'}</dd></div>
  </dl>
  <p className="demo-note">Made-up prices, for illustration. Includes 0.2% cost a trade.</p>
 </section>;
}
