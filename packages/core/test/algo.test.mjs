import test from 'node:test';
import assert from 'node:assert/strict';
import {arm,tick,panic,recover,halt,liveBlockers,cleanConfig,emptyState,LIMITS} from '../src/algo.mjs';

const at=(h,m)=>Date.UTC(2026,11,11,h,m)-19800000;   // IST clock time on Fri 11 Dec 2026
const bar=(h,m,o,hi,l,c)=>({t:at(h,m),o,h:hi,l,c,v:1000});
// Range 09:15-09:25 is 98-100. The 09:35 candle closes above it, so the breakout is confirmed at 09:40.
const bars=[bar(9,15,99,100,98,99),bar(9,20,99,100,98.5,99.5),bar(9,25,99.5,100,98.5,99),bar(9,30,99,99.8,98.8,99.5),bar(9,35,99.5,101.2,99.4,101)];

function rig({price=101,failStop=false,now=at(9,41),state=emptyState(),symbols=['AAA']}={}){
 const calls=[],book={};
 let n=0;
 const broker={name:'Fake',
  async place(o){calls.push(['place',o.side,o.type,o.qty]);if(failStop&&o.type==='SL_M')throw Error('rejected');const id='O'+ ++n;book[id]={...o,status:o.type==='MARKET'?'EXECUTED':'OPEN',filled:o.type==='MARKET'?o.qty:0,avg:o.type==='MARKET'?ctx.price:null};return {id,status:book[id].status};},
  async detail(id){return {status:book[id].status,filled:book[id].filled,avg:book[id].avg};},
  async cancel(id){calls.push(['cancel',id]);if(book[id].status==='OPEN')book[id].status='CANCELLED';return {status:book[id].status};}};
 const ctx={state,config:{symbols,capital:100000,dailyLossPct:1.5},now,price,wait:0,broker,calls,book,
  bars:async()=>bars,quote:async()=>ctx.price,save:async()=>{}};
 return ctx;
}
const armed=s=>arm(s,'dry',at(9,0));

test('nothing is ordered unless the trader is armed',async()=>{
 const c=rig();await tick(c);assert.equal(c.calls.length,0);
});
test('a fresh breakout buys, then places the stop straight away',async()=>{
 const c=rig({state:armed(emptyState())});await tick(c);
 const p=c.state.positions.AAA;
 assert.ok(p&&p.qty>0&&p.stopId,'position with a stop');
 assert.deepEqual(c.calls.map(x=>x.slice(0,3).join(' ')),['place BUY MARKET','place SELL SL_M']);
 assert.ok(p.stop<p.entry&&p.target>p.entry);
 assert.ok(p.qty*(p.entry-p.stop)<=1000+1,'risk within 1% of capital');
});
test('it never buys the same stock twice in a day',async()=>{
 const c=rig({state:armed(emptyState())});await tick(c);const n=c.calls.length;await tick(c);assert.equal(c.calls.length,n);
});
test('if the stop cannot be placed the position is sold and trading halts',async()=>{
 const c=rig({state:armed(emptyState()),failStop:true});await tick(c);
 assert.ok(c.state.halted);assert.equal(Object.keys(c.state.positions).length,0);
 assert.ok(c.calls.some(x=>x[1]==='SELL'&&x[2]==='MARKET'));
});
test('target hit cancels the stop and sells',async()=>{
 const c=rig({state:armed(emptyState())});await tick(c);
 c.price=c.state.positions.AAA.target+1;c.now=at(10,30);await tick(c);
 assert.equal(Object.keys(c.state.positions).length,0);
 assert.ok(c.calls.some(x=>x[0]==='cancel'));assert.ok(c.state.pnl>0);
});
test('a stop that fired at the broker closes the position without selling again',async()=>{
 const c=rig({state:armed(emptyState())});await tick(c);
 const id=c.state.positions.AAA.stopId;c.book[id].status='EXECUTED';c.book[id].avg=c.state.positions.AAA.stop;
 const sells=c.calls.filter(x=>x[1]==='SELL').length;c.now=at(10,30);c.price=c.state.positions.AAA.stop;await tick(c);
 assert.equal(c.calls.filter(x=>x[1]==='SELL').length,sells);assert.ok(c.state.pnl<0);
});
test('everything is closed at 15:00',async()=>{
 const c=rig({state:armed(emptyState())});await tick(c);c.now=at(15,0);await tick(c);
 assert.equal(Object.keys(c.state.positions).length,0);
});
test('an old breakout is not chased',async()=>{
 const c=rig({state:armed(emptyState()),now:at(11,0)});await tick(c);
 assert.equal(c.calls.length,0);assert.ok(c.state.log.some(l=>/too old/.test(l.text)));
});
test('a price that ran away from the breakout is not chased',async()=>{
 const c=rig({state:armed(emptyState()),price:103});await tick(c);assert.equal(c.calls.length,0);
});
test('the daily loss limit halts and flattens',async()=>{
 const c=rig({state:armed(emptyState())});await tick(c);
 c.price=c.state.positions.AAA.stop+.01;c.state.pnl=-1500;c.now=at(10,30);await tick(c);
 assert.ok(c.state.halted&&/loss limit/.test(c.state.halted.reason));assert.equal(Object.keys(c.state.positions).length,0);
});
test('three errors in a row halt it',async()=>{
 const c=rig({state:armed(emptyState())});c.bars=async()=>{throw Error('feed down');};
 for(let i=0;i<LIMITS.errorsToHalt;i++)await tick(c);
 assert.ok(c.state.halted);
});
test('the panic button closes everything and disarms',async()=>{
 const c=rig({state:armed(emptyState())});await tick(c);await panic(c);
 assert.equal(Object.keys(c.state.positions).length,0);assert.equal(c.state.armed,null);assert.ok(c.state.halted);
});
test('an order interrupted mid-send halts on restart',async()=>{
 const s=emptyState();s.intents.x={status:'sending'};const c=rig({state:armed(s)});await recover(c);
 assert.ok(c.state.halted&&/stopped while an order/.test(c.state.halted.reason));
});
test('a position left from an earlier day halts it',async()=>{
 const s=armed(emptyState());s.day='2026-12-10';s.armed={mode:'dry'};s.positions.AAA={symbol:'AAA',qty:5,entry:100,stop:99,target:102};
 const c=rig({state:s});await tick(c);assert.ok(c.state.halted);
});
test('live trading stays blocked until every gate is open',()=>{
 const base={state:emptyState(),config:{symbols:['A']},env:{GROWW_ALLOW_LIVE_ORDERS:'1'},groww:true,today:'2026-12-11'};
 assert.equal(liveBlockers(base).length,1);
 assert.equal(liveBlockers({...base,state:{...base.state,dryDays:['2026-12-10']}}).length,0);
 assert.ok(liveBlockers({...base,env:{}}).some(b=>/switched off/.test(b)));
 assert.ok(liveBlockers({...base,groww:false,config:{symbols:[]}}).length>=3);
});
test('settings can only be tightened, never past the hard caps',()=>{
 const c=cleanConfig({symbols:['a','b','c','d','a','bad sym!'],capital:1e12,dailyLossPct:50});
 assert.deepEqual(c.symbols,['A','B','C']);assert.equal(c.capital,25000);assert.equal(c.dailyLossPct,1.5);
});
