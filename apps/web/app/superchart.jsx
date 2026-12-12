'use client';
// A full charting desk on TradingView's Lightweight Charts, with drawing tools in an SVG layer on top.
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createChart,CandlestickSeries,BarSeries,LineSeries,AreaSeries,HistogramSeries,ColorType,CrosshairMode,LineStyle,PriceScaleMode} from 'lightweight-charts';
import {sma,ema,rsi,macd,bollinger,vwap,heikinAshi,technicals} from '@tradethesis/core/indicators.mjs';
import {overall} from '@tradethesis/core/signals.mjs';
import ParamPrompt from './param-prompt';
import {fromChartPrompt} from '@tradethesis/core/params.mjs';
import Icon from './icons';
import Notes from './notes';
import {useDark} from './theming';
import {tone} from './tone.mjs';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
const UP='#258663',DOWN='#be6257';
const timeframes=['5m','15m','30m','1h','1D','1W'];
const types={candles:'Candles',hollow:'Hollow candles',heikin:'Heikin Ashi',bars:'Bars',line:'Line',area:'Area'};
const catalog={sma:['Moving average',20],ema:['Exponential average',21],bollinger:['Bollinger bands',20],vwap:['VWAP (intraday)'],volume:['Volume'],rsi:['RSI',14],macd:['MACD']};
const palette=['#2563c9','#d97706','#7c3aed','#0f8b8d','#c0267a','#111111'];
const tools=[['cursor','Select'],['hline','Horizontal line'],['trend','Trend line'],['ray','Ray'],['rect','Box'],['fib','Fibonacci levels'],['measure','Measure']];
const ranges=[['1M',30],['3M',91],['6M',182],['1Y',365],['All',0]];
const start={symbol:'TCS',tf:'1D',type:'candles',scale:'linear',studies:[{id:1,kind:'volume'},{id:2,kind:'sma',n:20},{id:3,kind:'sma',n:50}],watch:['TCS','INFY','HINDUNILVR','SUNPHARMA','HCLTECH']};
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const compact=n=>Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:2}).format(n);
const when=(t,intraday)=>new Date(t*1000).toLocaleString('en-IN',{timeZone:'UTC',day:'2-digit',month:'short',year:'2-digit',...(intraday?{hour:'2-digit',minute:'2-digit',hour12:false}:{})});
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const get=async url=>{const r=await fetch(url),d=await r.json();if(!r.ok)throw Error(d.error);return d;};

// Position of a time in bar units, so drawings stay put when the timeframe changes.
function logicalOf(bars,t){
 let lo=0,hi=bars.length-1;
 const step=bars.length>1?bars[hi].time-bars[hi-1].time:86400;
 if(t>=bars[hi].time)return hi+(t-bars[hi].time)/step;
 if(t<=bars[0].time)return (t-bars[0].time)/step;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(bars[mid].time<=t)lo=mid;else hi=mid;}
 return lo+(t-bars[lo].time)/(bars[hi].time-bars[lo].time);
}
function timeOf(bars,logical){
 const last=bars.length-1,step=last?bars[last].time-bars[last-1].time:86400,i=Math.floor(logical);
 if(logical>=last)return bars[last].time+(logical-last)*step;
 if(logical<0)return bars[0].time+logical*step;
 return bars[i].time+(logical-i)*(bars[i+1].time-bars[i].time);
}

function Shape({d,x,y,width,bars,selected,onSelect}){
 const [a,b]=d.points,x1=x(a.time),y1=y(a.price),x2=b&&x(b.time),y2=b&&y(b.price);
 if(y1==null||(b&&y2==null))return null;
 const props={className:'shape'+(selected?' selected':''),onClick:onSelect};
 if(d.tool==='hline')return <g {...props}><line className="hit" x1={0} x2={width} y1={y1} y2={y1}/><line x1={0} x2={width} y1={y1} y2={y1}/><text x={width-6} y={y1-5} textAnchor="end">{fmt(a.price)}</text></g>;
 if(!b||x1==null||x2==null)return null;
 if(d.tool==='trend'||d.tool==='ray'){
  let ex=x2,ey=y2;
  if(d.tool==='ray'&&x2!==x1){ex=x2>x1?width:0;ey=y1+(y2-y1)*(ex-x1)/(x2-x1);}
  return <g {...props}><line className="hit" x1={x1} y1={y1} x2={ex} y2={ey}/><line x1={x1} y1={y1} x2={ex} y2={ey}/><circle cx={x1} cy={y1} r={3.5}/><circle cx={x2} cy={y2} r={3.5}/></g>;
 }
 const left=Math.min(x1,x2),top=Math.min(y1,y2),w=Math.abs(x2-x1),h=Math.abs(y2-y1);
 if(d.tool==='rect')return <g {...props}><rect x={left} y={top} width={w} height={h}/></g>;
 if(d.tool==='fib')return <g {...props}>{[0,.236,.382,.5,.618,.786,1].map(f=>{const price=b.price+(a.price-b.price)*f,py=y(price);return <g key={f}><line className="hit" x1={left} x2={left+w} y1={py} y2={py}/><line x1={left} x2={left+w} y1={py} y2={py}/><text x={left+w+5} y={py+3}>{(f*100).toFixed(1)}% · {fmt(price)}</text></g>;})}</g>;
 const change=b.price-a.price,count=Math.round(Math.abs(logicalOf(bars,b.time)-logicalOf(bars,a.time)));
 return <g {...props} className={props.className+' measure '+(change<0?'down':'up')}><rect x={left} y={top} width={w} height={h}/><text x={left+w/2} y={top-7} textAnchor="middle">{change>=0?'+':''}{fmt(change)} ({(change/a.price*100).toFixed(2)}%) · {count} bars</text></g>;
}

// One chart instance per data or settings change; zoom is kept unless the symbol or timeframe changes.
function Canvas({data,type,scale,studies,tool,drawings,onDraw,selected,onSelect,range,apiRef,live}){
 const box=useRef(null),view=useRef({}),[hover,setHover]=useState(null),[geo,setGeo]=useState(null),[draft,setDraft]=useState(null),[pointer,setPointer]=useState(null);
 const dark=useDark();
 const {bars}=data,intraday=!['1D','1W'].includes(data.tf),key=data.symbol+data.tf;
 const shown=useMemo(()=>type==='heikin'?heikinAshi(bars):bars,[bars,type]);
 const lines=useMemo(()=>{
  const c=bars.map(b=>b.close);let colour=0;
  return studies.flatMap(s=>{
   const next=()=>{const p=palette[colour++%palette.length];return dark?tone(p):p;};
   if(s.kind==='sma')return [{id:s.id,name:'MA '+s.n,color:next(),values:sma(c,s.n)}];
   if(s.kind==='ema')return [{id:s.id,name:'EMA '+s.n,color:next(),values:ema(c,s.n)}];
   if(s.kind==='vwap')return intraday?[{id:s.id,name:'VWAP',color:next(),values:vwap(bars)}]:[];
   if(s.kind==='bollinger'){const b=bollinger(c,s.n),color=next();return [{id:s.id,name:'BB upper',color,values:b.upper},{id:s.id,name:'BB mid',color,values:b.mid,dashed:true},{id:s.id,name:'BB lower',color,values:b.lower}];}
   return [];
  });
 },[bars,studies,intraday,dark]);
 const series=useRef(null),chartRef=useRef(null);
 useEffect(()=>{
  const t=c=>dark?tone(c):c;
  const chart=createChart(box.current,{autoSize:true,
   layout:{background:{type:ColorType.Solid,color:t('#ffffff')},textColor:t('#555555'),fontFamily:'ui-monospace, Menlo, monospace',fontSize:11,panes:{separatorColor:t('#e0e0e0')}},
   grid:{vertLines:{color:t('#f3f3f3')},horzLines:{color:t('#f3f3f3')}},crosshair:{mode:CrosshairMode.Normal},localization:{locale:'en-IN'},
   rightPriceScale:{borderColor:t('#e6e6e6'),mode:{linear:PriceScaleMode.Normal,log:PriceScaleMode.Logarithmic,percent:PriceScaleMode.Percentage}[scale]},
   timeScale:{borderColor:t('#e6e6e6'),timeVisible:intraday,secondsVisible:false,rightOffset:8}});
  const points=values=>values.flatMap((v,i)=>v==null?[]:[{time:bars[i].time,value:v}]);
  let main;
  if(type==='line')main=chart.addSeries(LineSeries,{color:t('#111111'),lineWidth:2});
  else if(type==='area')main=chart.addSeries(AreaSeries,{lineColor:t('#111111'),topColor:t('#11111126'),bottomColor:t('#11111100'),lineWidth:2});
  else if(type==='bars')main=chart.addSeries(BarSeries,{upColor:t(UP),downColor:t(DOWN)});
  else main=chart.addSeries(CandlestickSeries,{upColor:type==='hollow'?t('#ffffff'):t(UP),downColor:t(DOWN),borderVisible:type==='hollow',borderUpColor:t(UP),borderDownColor:t(DOWN),wickUpColor:t(UP),wickDownColor:t(DOWN)});
  main.setData(['line','area'].includes(type)?shown.map(b=>({time:b.time,value:b.close})):shown);
  for(const l of lines)chart.addSeries(LineSeries,{color:l.color,lineWidth:1.5,lineStyle:l.dashed?LineStyle.Dashed:LineStyle.Solid,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false}).setData(points(l.values));
  if(studies.some(s=>s.kind==='volume')){
   const v=chart.addSeries(HistogramSeries,{priceScaleId:'volume',priceFormat:{type:'volume'},priceLineVisible:false,lastValueVisible:false});
   v.setData(bars.map(b=>({time:b.time,value:b.volume,color:b.close>=b.open?t('#25866344'):t('#be625744')})));
   chart.priceScale('volume').applyOptions({scaleMargins:{top:.82,bottom:0}});
  }
  let pane=0;
  for(const s of studies){
   if(s.kind==='rsi'){
    pane++;const r=chart.addSeries(LineSeries,{color:t('#7c3aed'),lineWidth:1.5,title:'RSI '+s.n,priceLineVisible:false},pane);
    r.setData(points(rsi(bars.map(b=>b.close),s.n)));
    for(const price of [30,70])r.createPriceLine({price,color:t('#bbbbbb'),lineStyle:LineStyle.Dashed,lineWidth:1,axisLabelVisible:false});
   }
   if(s.kind==='macd'){
    pane++;const m=macd(bars.map(b=>b.close)),quiet={priceLineVisible:false,lastValueVisible:false};
    chart.addSeries(HistogramSeries,quiet,pane).setData(points(m.histogram).map(p=>({...p,color:p.value>=0?t('#25866377'):t('#be625777')})));
    chart.addSeries(LineSeries,{color:t('#2563c9'),lineWidth:1.5,title:'MACD',...quiet},pane).setData(points(m.line));
    chart.addSeries(LineSeries,{color:t('#d97706'),lineWidth:1.5,...quiet},pane).setData(points(m.signal));
   }
  }
  const panes=chart.panes();panes[0].setStretchFactor(4);panes.slice(1).forEach(p=>p.setStretchFactor(1.2));
  if(view.current.key===key&&view.current.range)chart.timeScale().setVisibleLogicalRange(view.current.range);
  else chart.timeScale().setVisibleLogicalRange({from:Math.max(0,bars.length-160),to:bars.length+8});
  const move=e=>setHover(e.time??null);
  chart.subscribeCrosshairMove(move);
  chartRef.current=chart;series.current=main;apiRef.current=chart;
  // Drawings follow pan, zoom, resize and price-scale drags by checking the mapping each frame.
  let frame,last='';
  const track=()=>{
   const ts=chart.timeScale(),next={width:ts.width(),height:chart.panes()[0].getHeight(),a:ts.logicalToCoordinate(0),b:ts.logicalToCoordinate(100),c:main.priceToCoordinate(bars.at(-1).close),d:main.priceToCoordinate(bars.at(-1).close*1.1)};
   const sign=Object.values(next).join();
   if(sign!==last){last=sign;setGeo(next);}
   frame=requestAnimationFrame(track);
  };
  track();
  return()=>{cancelAnimationFrame(frame);view.current={key,range:chart.timeScale().getVisibleLogicalRange()};chartRef.current=null;series.current=null;apiRef.current=null;setGeo(null);chart.remove();};
 },[bars,shown,lines,type,scale,studies,key,intraday,apiRef,dark]);
 // Range buttons.
 useEffect(()=>{
  const chart=chartRef.current;if(!chart||!range)return;
  const from=range.days?bars.findIndex(b=>b.time>=bars.at(-1).time-range.days*86400):0;
  chart.timeScale().setVisibleLogicalRange({from:Math.max(0,from),to:bars.length+2});
 },[range]);// eslint-disable-line react-hooks/exhaustive-deps
 // The live price moves the last candle without redrawing everything.
 useEffect(()=>{
  const s=series.current,b=shown.at(-1);if(!s||!live||type==='heikin')return;
  s.update(['line','area'].includes(type)?{time:b.time,value:live}:{...b,close:live,high:Math.max(b.high,live),low:Math.min(b.low,live)});
 },[live,shown,type]);
 useEffect(()=>setDraft(null),[tool,key]);

 const at=e=>{
  const chart=chartRef.current,r=e.currentTarget.getBoundingClientRect();if(!chart||!series.current)return null;
  const logical=chart.timeScale().coordinateToLogical(e.clientX-r.left),price=series.current.coordinateToPrice(e.clientY-r.top);
  return logical==null||price==null?null:{time:timeOf(bars,logical),price};
 };
 const click=e=>{
  if(tool==='cursor')return;
  const p=at(e);if(!p)return;
  if(tool==='hline')return onDraw({tool,points:[p]});
  if(!draft)return setDraft(p);
  onDraw({tool,points:[draft,p]});setDraft(null);
 };
 const x=t=>chartRef.current?.timeScale().logicalToCoordinate(logicalOf(bars,t))??null;
 const y=price=>series.current?.priceToCoordinate(price)??null;
 const index=hover==null?bars.length-1:Math.max(0,Math.round(logicalOf(bars,hover))),bar=bars[index]??bars.at(-1),before=bars[index-1]??bar,change=bar.close-before.close;
 return <div className="canvas">
  <div className="ohlc">
   <p><b>{data.symbol}</b> · {data.tf} · {when(bar.time,intraday)}</p>
   <p className={change<0?'loss':'profit'}>O {fmt(bar.open)} H {fmt(bar.high)} L {fmt(bar.low)} C {fmt(bar.close)} {change>=0?'+':''}{fmt(change)} ({(change/before.close*100).toFixed(2)}%) <span>Vol {compact(bar.volume)}</span></p>
   <p>{lines.map((l,i)=><span key={i} style={{color:l.color}}>{l.name} {fmt(l.values[index])}</span>)}</p>
  </div>
  <div ref={box} className="plot" role="img" aria-label={data.symbol+' chart'}/>
  {geo&&<svg className={'draw '+(tool!=='cursor'?'active':'')} width={geo.width} height={geo.height} onClick={click} onMouseMove={e=>draft&&setPointer(at(e))}>
   {drawings.map(d=><Shape key={d.id} d={d} x={x} y={y} width={geo.width} bars={bars} selected={selected===d.id} onSelect={tool==='cursor'?()=>onSelect(d.id):undefined}/>)}
   {draft&&pointer&&<Shape d={{tool,points:[draft,pointer]}} x={x} y={y} width={geo.width} bars={bars}/>}
  </svg>}
  {tool!=='cursor'&&<p className="draw-hint">{tool==='hline'?'Click to place the line':draft?'Click the end point':'Click the start point'} · Esc to cancel</p>}
 </div>;
}

function SymbolSearch({symbol,onPick}){
 const [text,setText]=useState(symbol),[matches,setMatches]=useState([]),[open,setOpen]=useState(false);
 useEffect(()=>setText(symbol),[symbol]);
 useEffect(()=>{
  if(!open||!text.trim())return setMatches([]);
  let current=true;const t=setTimeout(()=>get('/api/candles?search='+encodeURIComponent(text)).then(d=>current&&setMatches(d.matches)).catch(()=>{}),200);
  return()=>{current=false;clearTimeout(t);};
 },[text,open]);
 const pick=s=>{if(s){onPick(s);setText(s);}setOpen(false);};
 return <form className="symbol-search" onSubmit={e=>{e.preventDefault();pick((matches.find(m=>m.symbol===text)??matches[0])?.symbol??text.trim());e.target.querySelector('input').blur();}}>
  <Icon name="scan" size={15}/>
  <input aria-label="Symbol" value={text} onFocus={e=>{setOpen(true);e.target.select();}} onBlur={()=>setTimeout(()=>setOpen(false),150)} onChange={e=>{setText(e.target.value.toUpperCase());setOpen(true);}}/>
  {open&&matches.length>0&&<ul>{matches.map(m=><li key={m.symbol}><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>pick(m.symbol)}><b>{m.symbol}</b><span>{m.name}</span></button></li>)}</ul>}
 </form>;
}

function Watchlist({list,current,onPick,onChange}){
 const [prices,setPrices]=useState({}),[add,setAdd]=useState('');
 const joined=list.join();
 useEffect(()=>{
  let live=true;
  // One at a time, to stay under Groww's rate limit.
  (async()=>{for(const s of joined.split(',').filter(Boolean)){
   try{const d=await get('/api/candles?tf=1D&symbol='+encodeURIComponent(s));const [a,b]=d.bars.slice(-2);if(live)setPrices(p=>({...p,[s]:{price:(b??a).close,change:b?(b.close/a.close-1)*100:0}}));}
   catch{if(live)setPrices(p=>({...p,[s]:{error:true}}));}
  }})();
  return()=>{live=false;};
 },[joined]);
 return <section className="watch">
  <h4>Watchlist</h4>
  <ul>{list.map(s=>{const p=prices[s];return <li key={s} className={s===current?'on':''}><button onClick={()=>onPick(s)}><b>{s}</b><span>{p?.error?'—':fmt(p?.price)}</span><em className={p?.change<0?'loss':'profit'}>{p&&!p.error?(p.change>=0?'+':'')+p.change.toFixed(2)+'%':''}</em></button><button className="drop" aria-label={'Remove '+s} onClick={()=>onChange(list.filter(x=>x!==s))}><Icon name="close" size={11}/></button></li>;})}</ul>
  <form onSubmit={e=>{e.preventDefault();const s=add.trim().toUpperCase();if(s&&!list.includes(s))onChange([...list,s].slice(0,15));setAdd('');}}><input aria-label="Add symbol to watchlist" placeholder="Add symbol" value={add} onChange={e=>setAdd(e.target.value)}/></form>
 </section>;
}

// Type what you want to know about the charted stock; the form then asks for the rest.
function ChartPrompt({symbol,onAsk,onRun}){
 const [text,setText]=useState('');
 const submit=e=>{
  e.preventDefault();const value=text.trim();if(!value)return;
  const need=fromChartPrompt(value,symbol);
  if(need)onAsk(need);else onRun(value);
  setText('');
 };
 return <form className="chart-prompt" onSubmit={submit}><Icon name="sparkle" size={15}/><input aria-label={'Ask about '+symbol} placeholder={'Ask about '+symbol+': news, trade, alert…'} value={text} onChange={e=>setText(e.target.value)}/><button disabled={!text.trim()} aria-label="Ask"><Icon name="send" size={13}/></button></form>;
}

export default function SuperChart({onRun,busy,onLive}){
 const [setup,setSetup]=useState(null),[data,setData]=useState(null),[error,setError]=useState(''),[tool,setTool]=useState('cursor'),[drawings,setDrawings]=useState([]),[selected,setSelected]=useState(null),[menu,setMenu]=useState(false),[side,setSide]=useState(true),[range,setRange]=useState(null),[live,setLive]=useState(null),[dayChange,setDayChange]=useState(null),[ask,setAsk]=useState(null);
 const root=useRef(null),apiRef=useRef(null);
 useEffect(()=>{setSetup({...start,symbol:getPrefs().symbol,...read('algo-chart',{})});if(window.innerWidth<900)setSide(false);},[]);
 useEffect(()=>{if(setup)write('algo-chart',setup);},[setup]);
 const patch=useCallback(p=>setSetup(s=>({...s,...p})),[]);
 const symbol=setup?.symbol,tf=setup?.tf;
 useEffect(()=>{
  if(!symbol)return;
  let current=true;setError('');setLive(null);setDayChange(null);setSelected(null);setRange(null);
  setDrawings(read('algo-draw:'+symbol,[]));
  get('/api/candles?symbol='+encodeURIComponent(symbol)+'&tf='+tf).then(d=>current&&setData(d)).catch(e=>current&&setError(e.message));
  const tick=()=>!document.hidden&&get('/api/candles?quote=1&symbol='+encodeURIComponent(symbol)).then(q=>{if(current&&q.price){setLive(q.price);setDayChange(q.changePct??null);}}).catch(()=>{});
  tick();const timer=setInterval(tick,10000);
  return()=>{current=false;clearInterval(timer);};
 },[symbol,tf]);
 const keep=next=>{setDrawings(next);write('algo-draw:'+symbol,next);};
 const removeSelected=()=>{keep(drawings.filter(d=>d.id!==selected));setSelected(null);};
 useEffect(()=>{
  const key=e=>{
   if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
   if(e.key==='Escape'){setTool('cursor');setSelected(null);setMenu(false);}
   if((e.key==='Delete'||e.key==='Backspace')&&selected){e.preventDefault();removeSelected();}
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 });
 const reading=useMemo(()=>data?technicals(data.bars):[],[data]);
 if(!setup)return null;
 const open=need=>setAsk({...need,at:Date.now()});
 const ready=data?.symbol===symbol&&data?.tf===tf,mood=overall(reading);
 const last=ready?live??data.bars.at(-1).close:null;
 const addStudy=kind=>{patch({studies:[...setup.studies,{id:Date.now(),kind,...(catalog[kind][1]?{n:catalog[kind][1]}:{})}]});setMenu(false);};
 const snapshot=()=>{const c=apiRef.current;if(!c)return;const a=document.createElement('a');a.href=c.takeScreenshot().toDataURL('image/png');a.download=symbol+'-'+tf+'.png';a.click();};
 return <div className="super" ref={root}>
  <div className="super-bar">
   <SymbolSearch symbol={symbol} onPick={s=>patch({symbol:s})}/>
   <div className="segment" role="group" aria-label="Timeframe">{timeframes.map(t=><button key={t} aria-pressed={tf===t} onClick={()=>patch({tf:t})}>{t}</button>)}</div>
   <select aria-label="Chart type" value={setup.type} onChange={e=>patch({type:e.target.value})}>{Object.entries(types).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <div className="menu"><button aria-expanded={menu} onClick={()=>setMenu(!menu)}><Icon name="chart" size={15}/>Indicators</button>{menu&&<ul>{Object.entries(catalog).map(([k,[name]])=><li key={k}><button onClick={()=>addStudy(k)}>{name}</button></li>)}</ul>}</div>
   <select aria-label="Price scale" value={setup.scale} onChange={e=>patch({scale:e.target.value})}><option value="linear">Linear</option><option value="log">Log</option><option value="percent">Percent</option></select>
   <span className="spacer"/>
   {last!=null&&<strong className="last">₹{fmt(last)}{dayChange!=null&&<em className={dayChange<0?'loss':'profit'}>{dayChange>=0?'▲':'▼'} {Math.abs(dayChange).toFixed(2)}%</em>}{live&&<i title="Live price"/>}</strong>}
   <button className="to-live" onClick={()=>onLive(symbol)}><Icon name="live" size={15}/>Live desk</button>
   <button className="icon" onClick={snapshot} title="Save chart image" aria-label="Save chart image"><Icon name="camera" size={16}/></button>
   <button className="icon" onClick={()=>document.fullscreenElement?document.exitFullscreen():root.current.requestFullscreen?.()} title="Full screen" aria-label="Full screen"><Icon name="expand" size={16}/></button>
   <button className="icon" onClick={()=>setSide(!side)} aria-pressed={side} title="Side panel" aria-label="Side panel"><Icon name="menu" size={16}/></button>
  </div>
  {setup.studies.length>0&&<div className="studies">{setup.studies.map(s=><span key={s.id}>{catalog[s.kind][0]}{s.n!=null&&<input type="number" min={2} max={300} aria-label={catalog[s.kind][0]+' length'} defaultValue={s.n} onChange={e=>{const n=Math.round(Number(e.target.value));if(n>=2&&n<=300)patch({studies:setup.studies.map(x=>x.id===s.id?{...x,n}:x)});}}/>}{s.kind==='vwap'&&['1D','1W'].includes(tf)&&<small>needs intraday</small>}<button aria-label={'Remove '+catalog[s.kind][0]} onClick={()=>patch({studies:setup.studies.filter(x=>x.id!==s.id)})}><Icon name="close" size={11}/></button></span>)}</div>}
  <div className="super-main">
   <div className="rail" role="toolbar" aria-label="Drawing tools">
    {tools.map(([id,name])=><button key={id} aria-pressed={tool===id} title={name} data-name={name} aria-label={name} onClick={()=>{setTool(id);setSelected(null);}}><Icon name={'draw-'+id} size={17}/></button>)}
    <hr/>
    <button title="Undo last drawing" aria-label="Undo last drawing" disabled={!drawings.length} onClick={()=>keep(drawings.slice(0,-1))}><Icon name="undo" size={17}/></button>
    <button title={selected?'Delete selected':'Delete all drawings'} aria-label={selected?'Delete selected':'Delete all drawings'} disabled={!drawings.length} onClick={()=>selected?removeSelected():window.confirm('Delete all drawings on '+symbol+'?')&&keep([])}><Icon name="trash" size={17}/></button>
   </div>
   <div className="stage" style={{position:'relative'}}>
    {error?<p className="notice">{error}</p>:!ready?<p className="loading">Loading {symbol} {tf} candles…</p>:
     <Canvas data={data} type={setup.type} scale={setup.scale} studies={setup.studies} tool={tool} drawings={drawings} selected={selected} onSelect={setSelected} range={range} apiRef={apiRef} live={live}
      onDraw={d=>{keep([...drawings,{...d,id:Date.now()}]);setTool('cursor');}}/>}
    {ask&&<div className="chart-ask"><ParamPrompt key={ask.at} ask={ask} busy={busy} onRun={onRun} onClose={()=>setAsk(null)}/></div>}
    <ChartPrompt symbol={symbol} onAsk={open} onRun={onRun}/>
    <div className="range">{ranges.map(([name,days])=><button key={name} aria-pressed={range?.name===name} onClick={()=>setRange({name,days})}>{name}</button>)}<span>{ready?data.source:''}{ready&&data.splits.length>0?' · split-adjusted':''} · IST</span></div>
   </div>
   {side&&<aside className="side-panel">
    <Watchlist list={setup.watch} current={symbol} onPick={s=>patch({symbol:s})} onChange={watch=>patch({watch})}/>
    {ready&&reading.length>0&&<section className="tech">
     <h4>Technicals: {mood.label.toLowerCase()}</h4>
     <div className="tech-bar">{[['positive',mood.up],['neutral',mood.flat],['negative',mood.down]].map(([k,n])=>n>0&&<span key={k} className={k} style={{flexGrow:n}}>{n}</span>)}</div>
     <ul className="signals">{reading.map(r=><li key={r.title} className={r.sentiment}><b>{r.title}</b><span>{r.why}</span></li>)}</ul>
     <Notes about={[...setup.studies.map(s=>s.kind),...reading.map(r=>r.title)].join(' ')} max={4}/>
    </section>}
    <section className="ask-chat"><h4>Ask about {symbol}</h4>{[['Plan next day','plan'],['News sentiment','news'],['Day-trade ticket','trade'],['Price alert','alerts'],['Backtest','backtest'],['Latest results','analyst']].map(([l,name])=><button key={name} onClick={()=>open({name,values:{symbol,...(name==='alerts'&&last?{price:String(last)}:{})}})}><Icon name={name==='backtest'?'grid':name} size={15}/>{l}</button>)}</section>
   </aside>}
  </div>
 </div>;
}
