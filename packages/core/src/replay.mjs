// A paper account that is fed one candle at a time. Used by Replay and by the options practice account.
// Every function returns a new state; nothing here talks to a broker.
import {charges} from './sizing.mjs';
import {optionCharges} from './options.mjs';

export const newAccount=cash=>({start:cash,orders:[],positions:{},trades:[],seq:0});
const round=n=>Math.round(n*100)/100;
const feesFor=(kind,qty,buy,sell)=>kind==='option'?optionCharges(qty,buy,sell):charges(qty,buy,sell);
export const realised=s=>s.trades.reduce((sum,t)=>sum+t.net,0);
export const openProfit=(s,prices)=>Object.values(s.positions).reduce((sum,p)=>sum+((prices[p.symbol]??p.avg)-p.avg)*p.qty,0);
// Money tied up: full price for bought options, a fifth for stocks, roughly 12% of strike for sold options.
export function blocked(p){
 const qty=Math.abs(p.qty);
 if(p.kind==='option')return p.qty>0?qty*p.avg:qty*(p.strike??p.avg*50)*.12;
 return qty*p.avg/5;
}
// A sold option covered by a bought one of the same kind only ties up the gap between their strikes.
export function tied(positions){
 const list=Object.values(positions),cover=list.filter(p=>p.kind==='option'&&p.qty>0).map(p=>({...p,left:p.qty}));
 return list.reduce((sum,p)=>{
  if(!(p.kind==='option'&&p.qty<0))return sum+blocked(p);
  let left=-p.qty,money=0;
  for(const h of cover){
   if(!left||h.type!==p.type||h.expiry!==p.expiry)continue;
   const n=Math.min(left,h.left);money+=n*Math.min(Math.abs(h.strike-p.strike),p.strike*.12);h.left-=n;left-=n;
  }
  return sum+money+(left?blocked({...p,qty:-left}):0);
 },0);
}
export const free=s=>s.start+realised(s)-tied(s.positions);

// Applies one fill to the position book, closing the opposite side first.
function fill(s,o,price,time,why){
 const sign=o.side==='buy'?1:-1,held=s.positions[o.symbol];
 let left=o.qty;
 if(held&&Math.sign(held.qty)!==sign){
  const qty=Math.min(left,Math.abs(held.qty)),long=held.qty>0,buy=long?held.avg:price,sell=long?price:held.avg;
  const gross=(sell-buy)*qty,fees=feesFor(held.kind,qty,buy,sell);
  s.trades.push({id:++s.seq,symbol:o.symbol,side:long?'long':'short',qty,entry:held.avg,exit:price,opened:held.time,closed:time,gross:round(gross),fees:round(fees),net:round(gross-fees),why});
  held.qty+=sign*qty;left-=qty;
  if(!held.qty){delete s.positions[o.symbol];s.orders=s.orders.filter(x=>!(x.symbol===o.symbol&&x.closes));}
 }
 if(!left)return;
 const now=s.positions[o.symbol];
 if(now){
  const qty=Math.abs(now.qty)+left;
  now.avg=(now.avg*Math.abs(now.qty)+price*left)/qty;now.qty=sign*qty;
  if(o.stopLoss)now.stopLoss=o.stopLoss;if(o.target)now.target=o.target;
 }else s.positions[o.symbol]={symbol:o.symbol,qty:sign*left,avg:price,time,kind:o.kind??'stock',strike:o.strike,expiry:o.expiry,type:o.type,stopLoss:o.stopLoss||null,target:o.target||null};
}
// How much new money an order would tie up, after whatever it closes.
function needs(s,o,price){
 const held=s.positions[o.symbol],sign=o.side==='buy'?1:-1;
 const opening=held&&Math.sign(held.qty)!==sign?Math.max(0,o.qty-Math.abs(held.qty)):o.qty;
 if(!opening)return 0;
 const same=held&&Math.sign(held.qty)===sign,qty=(same?Math.abs(held.qty):0)+opening;
 const avg=same?(held.avg*Math.abs(held.qty)+price*opening)/qty:price;
 return tied({...s.positions,[o.symbol]:{qty:sign*qty,avg,kind:o.kind??'stock',strike:o.strike,type:o.type,expiry:o.expiry}})-tied(s.positions);
}
// order: {symbol, side, qty, order:'market'|'limit'|'stop', price?, stopLoss?, target?, kind?, strike?}
// A market order fills at the price on screen; the others wait for a later candle.
export function place(state,o,bar){
 const s=structuredClone(state),qty=Math.floor(o.qty),type=o.order??'market';
 if(!(qty>0))throw Error('Enter a quantity of at least 1.');
 const price=type==='market'?bar?.close:o.price;
 if(!(price>0))throw Error(type==='market'?'There is no price yet.':'Enter a price for the '+type+' order.');
 const long=o.side==='buy';
 if(o.stopLoss&&(long?o.stopLoss>=price:o.stopLoss<=price))throw Error(`For a ${o.side}, the stop loss must be ${long?'below':'above'} ${round(price)}.`);
 if(o.target&&(long?o.target<=price:o.target>=price))throw Error(`For a ${o.side}, the target must be ${long?'above':'below'} ${round(price)}.`);
 const money=needs(s,{...o,qty},price);
 if(money>free(s)+.01)throw Error(`Not enough paper money: this needs ₹${Math.ceil(money).toLocaleString('en-IN')}.`);
 if(type==='market')fill(s,{...o,qty},price,bar.time,'order');
 else s.orders.push({...o,qty,order:type,id:++s.seq});
 return s;
}
export function cancel(state,id){const s=structuredClone(state);s.orders=s.orders.filter(o=>o.id!==id);return s;}
export function protect(state,symbol,{stopLoss,target}){
 const s=structuredClone(state),p=s.positions[symbol];
 if(p){p.stopLoss=stopLoss||null;p.target=target||null;}
 return s;
}
// Moves time forward by one candle per symbol: {symbol: bar}. Stops are checked before targets, the worse case.
export function advance(state,bars){
 const s=structuredClone(state);
 for(const p of Object.values(s.positions)){
  const b=bars[p.symbol];if(!b)continue;
  const long=p.qty>0,out=(price,why)=>fill(s,{symbol:p.symbol,side:long?'sell':'buy',qty:Math.abs(p.qty)},price,b.time,why);
  if(p.stopLoss&&(long?b.low<=p.stopLoss:b.high>=p.stopLoss))out(long?Math.min(b.open,p.stopLoss):Math.max(b.open,p.stopLoss),'stop loss');
  else if(p.target&&(long?b.high>=p.target:b.low<=p.target))out(long?Math.max(b.open,p.target):Math.min(b.open,p.target),'target');
 }
 for(const o of [...s.orders]){
  const b=bars[o.symbol];if(!b)continue;
  const buy=o.side==='buy',falls=(o.order==='limit')===buy;
  if(falls?b.low>o.price:b.high<o.price)continue;
  const price=falls?Math.min(b.open,o.price):Math.max(b.open,o.price);
  s.orders=s.orders.filter(x=>x.id!==o.id);
  // Money may have been used since the order was placed.
  if(needs(s,o,price)<=free(s)+.01)fill(s,o,price,b.time,o.order+' order');
 }
 return s;
}
export function close(state,symbol,price,time,why='closed'){
 const s=structuredClone(state),p=s.positions[symbol];
 if(p&&price>=0)fill(s,{symbol,side:p.qty>0?'sell':'buy',qty:Math.abs(p.qty)},price,time,why);
 return s;
}
export function flatten(state,prices,time,why='square off'){
 let s=structuredClone(state);s.orders=[];
 for(const symbol of Object.keys(s.positions))if(prices[symbol]!=null)s=close(s,symbol,prices[symbol],time,why);
 return s;
}
export function scorecard(s){
 const wins=s.trades.filter(t=>t.net>0),losses=s.trades.filter(t=>t.net<=0),sum=list=>list.reduce((a,t)=>a+t.net,0);
 let total=0,peak=0,drawdown=0;
 for(const t of s.trades){total+=t.net;peak=Math.max(peak,total);drawdown=Math.max(drawdown,peak-total);}
 return {net:round(total),fees:round(s.trades.reduce((a,t)=>a+t.fees,0)),count:s.trades.length,
  winRate:s.trades.length?100*wins.length/s.trades.length:null,
  avgWin:wins.length?sum(wins)/wins.length:null,avgLoss:losses.length?sum(losses)/losses.length:null,
  best:s.trades.length?Math.max(...s.trades.map(t=>t.net)):null,worst:s.trades.length?Math.min(...s.trades.map(t=>t.net)):null,
  drawdown:round(drawdown),returnPct:100*total/s.start};
}
