// Nifty option maths. No server imports, so the browser can price and draw payoffs live.
// A leg is {type:'CE'|'PE', strike, side:1 (bought) | -1 (sold), lots, price}.
export const RATE=.065,STEP=50,LOT=65;
const YEAR=365*86400000;
const pdf=x=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
// Abramowitz-Stegun approximation, good to about 7 decimal places.
export function cdf(x){
 const k=1/(1+.2316419*Math.abs(x)),p=pdf(x)*k*(.319381530+k*(-.356563782+k*(1.781477937+k*(-1.821255978+k*1.330274429))));
 return x>=0?1-p:p;
}
// Contracts stop trading at 15:30 IST (10:00 UTC) on expiry day.
export const expiryTime=expiry=>Date.parse(expiry+'T10:00:00Z');
export const yearsLeft=(expiry,now=Date.now())=>Math.max(0,(expiryTime(expiry)-now)/YEAR);
export const intrinsic=(type,spot,strike)=>Math.max(0,type==='CE'?spot-strike:strike-spot);
// Black-Scholes. iv is a fraction (0.13 = 13%). theta is per day, vega per 1 point of iv.
export function priceOption(type,spot,strike,years,iv,rate=RATE){
 if(!(years>0)||!(iv>0)){
  const price=intrinsic(type,spot,strike);
  return {price,delta:price>0?(type==='CE'?1:-1):0,gamma:0,theta:0,vega:0};
 }
 const root=Math.sqrt(years),d1=(Math.log(spot/strike)+(rate+iv*iv/2)*years)/(iv*root),d2=d1-iv*root,disc=strike*Math.exp(-rate*years),call=type==='CE';
 return {
  price:call?spot*cdf(d1)-disc*cdf(d2):disc*cdf(-d2)-spot*cdf(-d1),
  delta:call?cdf(d1):cdf(d1)-1,
  gamma:pdf(d1)/(spot*iv*root),
  theta:(-spot*pdf(d1)*iv/(2*root)+(call?-1:1)*rate*disc*cdf(call?d2:-d2))/365,
  vega:spot*pdf(d1)*root/100
 };
}
export function impliedVol(type,price,spot,strike,years){
 if(!(price>0&&years>0))return null;
 let low=.01,high=3;
 if(price<priceOption(type,spot,strike,years,low).price||price>priceOption(type,spot,strike,years,high).price)return null;
 for(let i=0;i<60;i++){const mid=(low+high)/2;if(priceOption(type,spot,strike,years,mid).price>price)high=mid;else low=mid;}
 return (low+high)/2;
}

// A made-up but sensibly shaped chain, for demo mode only.
export function modelChain(spot,expiry,now=Date.now(),iv=.13,count=15){
 const atm=Math.round(spot/STEP)*STEP,years=yearsLeft(expiry,now),rows=[];
 for(let i=-count;i<=count;i++){
  const strike=atm+i*STEP,skew=iv+Math.max(0,(spot-strike)/spot)*.5+Math.abs(strike-spot)/spot*.15;
  const side=type=>{
   const g=priceOption(type,spot,strike,years,skew),round=strike%500===0?2.2:strike%100===0?1.4:1;
   const oi=Math.round(90000*round*Math.exp(-(((i-(type==='CE'?4:-4))/7)**2)));
   return {ltp:Math.max(.05,Math.round(g.price*20)/20),oi,volume:oi*3,iv:skew*100,delta:g.delta,gamma:g.gamma,theta:g.theta,vega:g.vega};
  };
  rows.push({strike,CE:side('CE'),PE:side('PE')});
 }
 return rows;
}
export function chainStats(rows,spot){
 if(!rows.length)return null;
 const total=(type,key)=>rows.reduce((sum,r)=>sum+(r[type]?.[key]??0),0);
 const atm=rows.reduce((best,r)=>Math.abs(r.strike-spot)<Math.abs(best.strike-spot)?r:best).strike;
 // Max pain: the settlement price at which option buyers would collect the least.
 const pain=at=>rows.reduce((sum,r)=>sum+(r.CE?.oi??0)*intrinsic('CE',at,r.strike)+(r.PE?.oi??0)*intrinsic('PE',at,r.strike),0);
 const top=type=>rows.reduce((best,r)=>(r[type]?.oi??0)>(best[type]?.oi??0)?r:best).strike;
 const calls=total('CE','oi'),puts=total('PE','oi'),row=rows.find(r=>r.strike===atm);
 const ivs=[row.CE?.iv,row.PE?.iv].filter(v=>v>0);
 return {atm,pcr:calls?puts/calls:null,maxPain:calls||puts?rows.reduce((best,r)=>pain(r.strike)<pain(best)?r.strike:best,rows[0].strike):null,
  resistance:calls?top('CE'):null,support:puts?top('PE'):null,iv:ivs.length?ivs.reduce((a,b)=>a+b)/ivs.length:null,
  // The straddle price is the move the market is paying for by expiry.
  move:(row.CE?.ltp??0)+(row.PE?.ltp??0)};
}

export const payoffAt=(legs,at,lot=LOT)=>legs.reduce((sum,l)=>sum+l.side*(intrinsic(l.type,at,l.strike)-l.price)*l.lots*lot,0);
// Payoff at expiry is straight lines between strikes, so the extremes and break-evens can be found exactly.
export function payoff(legs,lot=LOT){
 if(!legs.length)return null;
 const strikes=[...new Set(legs.map(l=>l.strike))].sort((a,b)=>a-b),points=[0,...strikes];
 const slope=legs.reduce((sum,l)=>sum+(l.type==='CE'?l.side*l.lots*lot:0),0);
 const values=points.map(p=>payoffAt(legs,p,lot)),breakevens=[];
 for(let i=1;i<points.length;i++){const a=values[i-1],b=values[i];if(a*b<0)breakevens.push(points[i-1]+(points[i]-points[i-1])*a/(a-b));else if(b===0&&a!==0)breakevens.push(points[i]);}
 const last=values.at(-1);if(slope&&last*slope<0)breakevens.push(points.at(-1)-last/slope);
 return {maxProfit:slope>0?Infinity:Math.max(...values),maxLoss:slope<0?-Infinity:Math.min(...values),breakevens,
  premium:legs.reduce((sum,l)=>sum-l.side*l.price*l.lots*lot,0)};
}
export function netGreeks(legs,rows,lot=LOT){
 const sum={delta:0,gamma:0,theta:0,vega:0};
 for(const l of legs){
  const q=rows.find(r=>r.strike===l.strike)?.[l.type];
  for(const k in sum)sum[k]+=l.side*l.lots*lot*(q?.[k]??0);
 }
 return sum;
}
// Strikes are given in steps away from the at-the-money strike.
export const strategies=[
 {id:'call',name:'Long call',view:'Rise',legs:[['CE',0,1]]},
 {id:'put',name:'Long put',view:'Fall',legs:[['PE',0,1]]},
 {id:'bullspread',name:'Bull call spread',view:'Mild rise',legs:[['CE',0,1],['CE',4,-1]]},
 {id:'bearspread',name:'Bear put spread',view:'Mild fall',legs:[['PE',0,1],['PE',-4,-1]]},
 {id:'bullput',name:'Bull put spread',view:'Holds up',legs:[['PE',-2,-1],['PE',-6,1]]},
 {id:'bearcall',name:'Bear call spread',view:'Stays down',legs:[['CE',2,-1],['CE',6,1]]},
 {id:'straddle',name:'Long straddle',view:'Big move',legs:[['CE',0,1],['PE',0,1]]},
 {id:'strangle',name:'Long strangle',view:'Huge move',legs:[['CE',4,1],['PE',-4,1]]},
 {id:'shortstraddle',name:'Short straddle',view:'No move',legs:[['CE',0,-1],['PE',0,-1]]},
 {id:'shortstrangle',name:'Short strangle',view:'Small move',legs:[['CE',4,-1],['PE',-4,-1]]},
 {id:'condor',name:'Iron condor',view:'Range-bound',legs:[['PE',-8,1],['PE',-4,-1],['CE',4,-1],['CE',8,1]]},
 {id:'butterfly',name:'Iron butterfly',view:'Pinned',legs:[['PE',-4,1],['PE',0,-1],['CE',0,-1],['CE',4,1]]}
];
export function buildStrategy(id,rows,atm,lots=1){
 const legs=strategies.find(s=>s.id===id)?.legs.map(([type,steps,side])=>{
  const strike=atm+steps*STEP,price=rows.find(r=>r.strike===strike)?.[type]?.ltp;
  return price>0?{type,strike,side,lots,price}:null;
 });
 return legs?.every(Boolean)?legs:null;
}
// Estimated charges for buying and later selling an option (premium value, not strike).
export function optionCharges(qty,buy,sell){
 const b=qty*buy,s=qty*sell,brokerage=40,exchange=(b+s)*.0003503,sebi=(b+s)*.000001;
 return brokerage+s*.0015+exchange+sebi+b*.00003+.18*(brokerage+exchange+sebi);
}

// Odds that the position ends in profit, if prices move as much as the current volatility assumes. An estimate, not a forecast.
export function chanceOfProfit(legs,spot,years,iv,lot=LOT){
 if(!legs.length)return null;
 const spread=Math.max(iv,.01)*Math.sqrt(Math.max(years,1/365));
 let won=0,all=0;
 for(let i=0;i<=600;i++){
  const z=-4+i/75,weight=Math.exp(-z*z/2);
  all+=weight;
  if(payoffAt(legs,spot*Math.exp((RATE*years)-spread*spread/2+spread*z),lot)>0)won+=weight;
 }
 return won/all;
}
