'use client';
// Most important thing top-left; secondary actions appear when you reach for them.
import {useEffect,useMemo,useState} from 'react';
import Icon from './icons';
import Notes from './notes';
import {TrendChart} from './charts';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
import {stats,sortRows,ranges} from '@tradethesis/core/dashboard.mjs';
import {marketOpen} from '@tradethesis/core/live.mjs';
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const percent=n=>n==null?'—':(n>=0?'+':'−')+Math.abs(n).toFixed(2)+'%';
const tone=n=>n==null?'':n<0?'loss':'profit';
const Delta=({value})=><span className={'delta '+tone(value)}>{value!=null&&(value<0?'▼':'▲')} {percent(value)}</span>;
const day=t=>new Date(t*1000).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
function ago(t){const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m<60?m+' min ago':m<1440?Math.floor(m/60)+' h ago':Math.floor(m/1440)+' d ago';}
async function get(url){const r=await fetch(url),d=await r.json();if(!r.ok)throw Error(d.error||'Could not load.');return d;}
function watched(favourite){
 let list=[];
 try{list=JSON.parse(localStorage.getItem('algo-chart'))?.watch??[];}catch{}
 if(!list.length)list=['TCS','INFY','HINDUNILVR','SUNPHARMA'];
 return [...new Set([favourite,...list])].slice(0,6);
}

function Spark({points}){
 if(!points||points.length<2)return null;
 const low=Math.min(...points),span=Math.max(...points)-low||1;
 const path=points.map((p,i)=>(i?'L':'M')+(i*72/(points.length-1)).toFixed(1)+' '+(20-(p-low)/span*18).toFixed(1)).join('');
 return <svg className={'sparkline '+(points.at(-1)>=points[0]?'up':'down')} viewBox="0 0 72 22" aria-hidden="true"><path d={path}/></svg>;
}
function Empty({icon,title,text,action,onClick}){
 return <div className="empty-state"><span><Icon name={icon} size={20}/></span><b>{title}</b><p>{text}</p><button type="button" onClick={onClick}>{action}</button></div>;
}
const Skeleton=({rows=4})=><div className="skeleton" aria-label="Loading">{Array.from({length:rows},(_,i)=><i key={i} style={{width:92-i*13+'%'}}/>)}</div>;

function Focus({symbol,data,error,onRun,onChart,onLive}){
 const [range,setRange]=useState('6M'),[hover,setHover]=useState(null);
 const bars=useMemo(()=>data?.bars.slice(-ranges.find(r=>r[0]===range)[1])??[],[data,range]);
 const points=useMemo(()=>bars.map(b=>({time:b.time,value:b.close})),[bars]);
 const first=bars[0]?.close,shown=hover??points.at(-1);
 return <section className="card focus">
  <header>
   <div><h2>{symbol}</h2>{shown&&<p className="figure"><b>{money(shown.value)}</b><Delta value={(shown.value/first-1)*100}/><small>{hover?day(shown.time):'over '+range}</small></p>}</div>
   <div className="seg" role="group" aria-label="Time range">{ranges.map(([r])=><button key={r} type="button" aria-pressed={range===r} onClick={()=>setRange(r)}>{r}</button>)}</div>
  </header>
  {error?<p className="card-error" role="alert">{error}</p>:!data?<Skeleton rows={5}/>:<>
   <TrendChart data={points} onHover={setHover} height={230} label={symbol+' closing price over '+range}/>
   <footer>
    <dl><div><dt>High</dt><dd>{money(Math.max(...bars.map(b=>b.high)))}</dd></div><div><dt>Low</dt><dd>{money(Math.min(...bars.map(b=>b.low)))}</dd></div><div><dt>Data</dt><dd>{data.source}</dd></div></dl>
    <div><button type="button" onClick={()=>onLive(symbol)}><Icon name="live" size={14}/>Live desk</button><button type="button" onClick={()=>onChart(symbol)}><Icon name="expand" size={14}/>Full chart</button><button type="button" className="solid" onClick={()=>onRun('/report '+symbol)}><Icon name="report" size={14}/>Report</button></div>
   </footer>
  </>}
 </section>;
}

function Paper({paper,prices,onSkill}){
 if(!paper)return <section className="card"><header><h2>Paper account</h2></header><Skeleton/></section>;
 const {positions=[],alerts=[]}=paper;
 const known=positions.filter(p=>prices[p.symbol]!=null),total=known.reduce((sum,p)=>sum+(prices[p.symbol]-p.entry)*p.qty,0);
 return <section className="card">
  <header><h2>Paper account</h2><span className="tag-quiet" data-tip="Practice only. Nothing reaches an exchange." tabIndex={0}>?</span></header>
  {known.length>0&&<p className="figure total"><b className={tone(total)}>{(total<0?'−':'+')+money(Math.abs(total))}</b><small>open profit or loss, before charges</small></p>}
  <h3>Open positions</h3>
  {positions.length?<ul className="list">{positions.map((p,i)=>{const now=prices[p.symbol],net=now==null?null:(now-p.entry)*p.qty;return <li key={i}><div><b>{p.symbol}</b><small>{p.qty} at {money(p.entry)}</small></div><span className={'num '+tone(net)}>{net==null?'—':(net<0?'−':'+')+money(Math.abs(net))}</span></li>;})}</ul>
  :<Empty icon="trade" title="No open positions" text="Make a ticket, check the risk, then approve it." action="New ticket" onClick={()=>onSkill('trade')}/>}
  <h3>Price alerts</h3>
  {alerts.length?<ul className="list">{alerts.slice(-4).reverse().map((a,i)=><li key={i}><div><b>{a.symbol}</b><small>{a.side} {money(a.price)}</small></div><span className={'pill '+(a.hit?'rang':'')}>{a.hit?'Rang':'Waiting'}</span></li>)}</ul>
  :<Empty icon="alerts" title="No alerts" text="Get told when a price is crossed." action="Set alert" onClick={()=>onSkill('alerts')}/>}
  {positions.length>0&&<Notes label="Managing positions" slugs={['money-management','position-sizing-formulas-and-drawdown-math']}/>}
 </section>;
}

const columns=[['symbol','Stock'],['last','Price'],['day','Day'],['month','1 month'],['year','1 year']];
function Watch({rows,current,onPick,onRun,onChart,onLive}){
 const [sort,setSort]=useState({key:null,down:true});
 const shown=sort.key?sortRows(rows,sort.key,sort.down):rows;
 const by=key=>setSort(s=>({key,down:s.key===key?!s.down:key!=='symbol'}));
 return <section className="card watchcard">
  <header><h2>Watchlist</h2><button type="button" className="link" onClick={()=>onChart(current)}>Edit in Superchart</button></header>
  <div className="table-scroll"><table>
   <thead><tr>{columns.map(([k,label])=><th key={k} aria-sort={sort.key===k?(sort.down?'descending':'ascending'):'none'}><button type="button" onClick={()=>by(k)}>{label}<i>{sort.key===k?(sort.down?'↓':'↑'):''}</i></button></th>)}<th>30 days</th></tr></thead>
   <tbody>{shown.map(r=><tr key={r.symbol} className={r.symbol===current?'current':''} onClick={()=>onPick(r.symbol)}>
    <th scope="row"><button type="button" className="name">{r.symbol}</button>
     <span className="row-actions"><button type="button" data-tip="Open in Live desk" aria-label={'Open '+r.symbol+' in Live desk'} onClick={e=>{e.stopPropagation();onLive(r.symbol);}}><Icon name="live" size={14}/></button>{[['trade','Day-trade ticket','/trade '+r.symbol+' '+getPrefs().capital],['news','News sentiment','/news '+r.symbol]].map(([icon,label,command])=><button key={icon} type="button" data-tip={label} aria-label={label+' for '+r.symbol} onClick={e=>{e.stopPropagation();onRun(command);}}><Icon name={icon} size={14}/></button>)}</span></th>
    {r.error?<td colSpan={5} className="muted">{r.error}</td>:r.last==null?<td colSpan={5}><Skeleton rows={1}/></td>:<>
     <td><span key={r.last} className={r.flash?'flash '+r.flash:''}>{money(r.last)}</span></td><td className={tone(r.day)}>{percent(r.day)}</td><td className={tone(r.month)}>{percent(r.month)}</td><td className={tone(r.year)}>{percent(r.year)}</td><td><Spark points={r.spark}/></td></>}
   </tr>)}</tbody>
  </table></div>
 </section>;
}

function Timeline({chats,onOpen,onNew}){
 return <section className="card">
  <header><h2>Recent research</h2></header>
  {chats.length?<ol className="timeline">{[...chats].sort((a,b)=>b.updated-a.updated).slice(0,6).map(c=><li key={c.id}><button type="button" onClick={()=>onOpen(c.id)} title={c.title}><b>{c.title}</b><small>{ago(c.updated)}</small></button></li>)}</ol>
  :<Empty icon="sparkle" title="Nothing yet" text="Ask about any NSE stock in your own words." action="Start research" onClick={onNew}/>}
 </section>;
}

// Current prices for the watchlist, one stock at a time to stay inside Groww's rate limit.
function useQuotes(symbols){
 const [quotes,setQuotes]=useState({}),joined=symbols.join();
 useEffect(()=>{
  if(!joined)return;
  let on=true,timer,i=0;const list=joined.split(',');
  const next=async()=>{
   const s=list[i++%list.length];
   if(!document.hidden)try{const {quote}=await get('/api/live?symbol='+encodeURIComponent(s));if(on)setQuotes(q=>{const old=q[s]?.price;return {...q,[s]:{...quote,flash:old==null||old===quote.price?q[s]?.flash:quote.price>old?'up':'down'}};});}catch{}
   if(on)timer=setTimeout(next,i<list.length?400:2500);
  };
  next();return()=>{on=false;clearTimeout(timer);};
 },[joined]);
 return quotes;
}

// What happened to your stocks, in one sentence.
function Headline({rows}){
 const known=rows.filter(r=>r.day!=null),up=known.filter(r=>r.day>0).length;
 const best=[...known].sort((a,b)=>b.day-a.day)[0],worst=[...known].sort((a,b)=>a.day-b.day)[0];
 const open=marketOpen(),date=new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Kolkata'});
 return <div className="headline">
  <p>{date} · {open?<><i/>Market open</>:'Market closed'}</p>
  <h1>{!known.length?'Reading your watchlist…':up===known.length?<>All {known.length} <em className="profit">up</em></>:!up?<>All {known.length} <em className="loss">down</em></>:<>{up} <em className="profit">up</em>, {known.length-up} <em className="loss">down</em></>}</h1>
  {known.length>1&&<p className="movers"><span>Best <b>{best.symbol}</b> <span className={tone(best.day)}>{percent(best.day)}</span></span><span>Weakest <b>{worst.symbol}</b> <span className={tone(worst.day)}>{percent(worst.day)}</span></span></p>}
 </div>;
}

export default function Dashboard({chats,onOpen,onNew,onRun,onSkill,onChart,onLive}){
 const [favourite]=useState(()=>getPrefs().symbol);
 const [symbols,setSymbols]=useState([]),[stocks,setStocks]=useState({}),[current,setCurrent]=useState(favourite),[paper,setPaper]=useState(null);
 useEffect(()=>{
  let live=true;const list=watched(favourite);setSymbols(list);
  get('/api/paper').then(p=>live&&setPaper(p)).catch(()=>live&&setPaper({}));
  // One at a time, to stay within the data provider's rate limit.
  (async()=>{for(const s of list){
   if(!live)return;
   try{const d=await get('/api/candles?tf=1D&symbol='+encodeURIComponent(s));if(live)setStocks(a=>({...a,[s]:{data:d}}));}
   catch(e){if(live)setStocks(a=>({...a,[s]:{error:e.message}}));}
  }})();
  return()=>{live=false;};
 },[favourite]);
 // Holdings that are not on the watchlist still need a price to show profit or loss.
 useEffect(()=>{
  if(!symbols.length)return;
  for(const s of new Set((paper?.positions??[]).map(p=>p.symbol)))if(!symbols.includes(s))get('/api/candles?tf=1D&symbol='+encodeURIComponent(s)).then(d=>setStocks(a=>({...a,[s]:{data:d}}))).catch(()=>{});
 },[paper,symbols]);
 const quotes=useQuotes(symbols);
 const rows=symbols.map(s=>{
  if(!stocks[s]?.data)return {symbol:s,error:stocks[s]?.error};
  const row=stats(s,stocks[s].data.bars),q=quotes[s];
  return q?{...row,last:q.price,day:q.changePct??row.day,flash:q.flash}:row;
 });
 const prices=Object.fromEntries(Object.entries(stocks).filter(([,v])=>v.data).map(([s,v])=>[s,quotes[s]?.price??v.data.bars.at(-1).close]));
 return <div className="dash">
  <div className="dash-top"><Headline rows={rows}/><div><button type="button" onClick={()=>onSkill('scan')}><Icon name="scan" size={15}/>Scan watchlist</button><button type="button" className="solid" onClick={onNew}><Icon name="newChat" size={15}/>New research</button></div></div>
  <div className="dash-grid">
   <Focus symbol={current} data={stocks[current]?.data} error={stocks[current]?.error} onRun={onRun} onChart={onChart} onLive={onLive}/>
   <Paper paper={paper} prices={prices} onSkill={onSkill}/>
   <Watch rows={rows} current={current} onPick={setCurrent} onRun={onRun} onChart={onChart} onLive={onLive}/>
   <Timeline chats={chats} onOpen={onOpen} onNew={onNew}/>
  </div>
 </div>;
}
