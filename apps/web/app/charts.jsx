'use client';
// Every chart in the app is TradingView's Lightweight Charts, drawing this app's own data.
import {useEffect,useRef,useState} from 'react';
import {createChart,createSeriesMarkers,CandlestickSeries,LineSeries,AreaSeries,ColorType,LineStyle,CrosshairMode} from 'lightweight-charts';
import {useDark} from './theming';
import {tone} from './tone.mjs';
const UP='#258663',DOWN='#be6257',GREY='#999999';
export const lineColors=['#111111','#8c8c8c','#4d4d4d','#b3b3b3','#2e2e2e','#707070'];
const fmt=n=>Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});

// React can re-run effects (hot reload, strict mode) while state still holds a chart that was already removed.
// Using one of those throws "Object is disposed", so every effect checks first.
const removed=new WeakSet();
const alive=chart=>!!chart&&!removed.has(chart);
// A colour as written for the light page, or its night version.
const shade=dark=>c=>dark?tone(c):c;
function useChart(box,intraday){
 const [chart,setChart]=useState(null),dark=useDark();
 useEffect(()=>{
  const t=shade(dark);
  const c=createChart(box.current,{autoSize:true,
   layout:{background:{type:ColorType.Solid,color:'transparent'},textColor:t('#666666'),fontFamily:'ui-monospace, Menlo, monospace',fontSize:11,attributionLogo:true},
   grid:{vertLines:{color:t('#f0f0f0')},horzLines:{color:t('#f0f0f0')}},
   rightPriceScale:{borderColor:t('#e6e6e6')},timeScale:{borderColor:t('#e6e6e6'),timeVisible:intraday,secondsVisible:false},
   crosshair:{mode:CrosshairMode.Normal},localization:{locale:'en-IN'},
   // The page keeps scrolling over a chart; pinch or drag the time axis to zoom.
   handleScroll:{vertTouchDrag:false},handleScale:{mouseWheel:false}});
  setChart(c);
  return()=>{removed.add(c);setChart(null);c.remove();};
 },[box,intraday,dark]);
 return chart;
}

// candles: {time,open,high,low,close}. `length` reserves room for candles not yet revealed by a replay.
export function PriceChart({candles,markers,lines,levels,height=320,intraday=false,length,label='Price chart'}){
 const box=useRef(null),chart=useChart(box,intraday),series=useRef(null),[hover,setHover]=useState(null),t=shade(useDark());
 useEffect(()=>{
  if(!alive(chart))return;
  const s=chart.addSeries(CandlestickSeries,{upColor:t(UP),downColor:t(DOWN),borderVisible:false,wickUpColor:t(UP),wickDownColor:t(DOWN)});
  series.current=s;
  const move=e=>setHover(e.seriesData.get(s)??null);
  chart.subscribeCrosshairMove(move);
  return()=>{series.current=null;if(alive(chart)){chart.unsubscribeCrosshairMove(move);chart.removeSeries(s);}};
 },[chart]);
 useEffect(()=>{
  const s=series.current;if(!alive(chart)||!s)return;
  s.setData(candles);
  if(length)chart.timeScale().setVisibleLogicalRange({from:-1,to:length});else chart.timeScale().fitContent();
 },[chart,candles,length]);
 useEffect(()=>{
  const s=series.current;if(!alive(chart)||!s)return;
  const overlays=(lines??[]).map((l,i)=>{const x=chart.addSeries(LineSeries,{color:t(lineColors[i%lineColors.length]),lineWidth:1.5,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});x.setData(l.data);return x;});
  const priceLines=(levels??[]).map(l=>s.createPriceLine({price:l.price,title:l.title,color:t(l.color),lineWidth:2,lineStyle:l.dashed?LineStyle.Dashed:LineStyle.Solid,axisLabelVisible:true}));
  // Price lines outside the candles would otherwise be cut off.
  s.applyOptions({autoscaleInfoProvider:base=>{const r=base();if(!r||!levels?.length)return r;const p=levels.map(l=>l.price);return {...r,priceRange:{minValue:Math.min(r.priceRange.minValue,...p),maxValue:Math.max(r.priceRange.maxValue,...p)}};}});
  const marks=createSeriesMarkers(s,(markers??[]).map(m=>({time:m.time,position:m.side==='buy'?'belowBar':'aboveBar',shape:m.side==='buy'?'arrowUp':'arrowDown',color:t(m.side==='buy'?'#14603f':'#a33a30'),text:m.text??(m.side==='buy'?'B':'S')})));
  // If the candle series is already gone, its markers and price lines went with it.
  return()=>{if(!alive(chart)||series.current!==s)return;marks.detach();priceLines.forEach(p=>s.removePriceLine(p));overlays.forEach(x=>chart.removeSeries(x));};
 },[chart,markers,lines,levels]);
 const bar=hover??candles.at(-1);
 return <figure className="tv">
  <figcaption>{bar&&<span className={bar.close>=bar.open?'profit':'loss'}>O {fmt(bar.open)} H {fmt(bar.high)} L {fmt(bar.low)} C {fmt(bar.close)}</span>}{(lines??[]).map((l,i)=><span key={l.name} className="legend" style={{'--c':t(lineColors[i%lineColors.length])}}>{l.name}</span>)}</figcaption>
  <div ref={box} style={{height}} role="img" aria-label={label}/>
 </figure>;
}

export function EquityChart({curve,height=240}){
 const box=useRef(null),chart=useChart(box,false),t=shade(useDark());
 useEffect(()=>{
  if(!alive(chart))return;
  const mine=chart.addSeries(AreaSeries,{lineColor:t('#111111'),topColor:t('#11111122'),bottomColor:t('#11111100'),lineWidth:2,priceLineVisible:false});
  const hold=chart.addSeries(LineSeries,{color:t(GREY),lineWidth:1.5,lineStyle:LineStyle.Dashed,priceLineVisible:false});
  mine.setData(curve.map(p=>({time:p.date,value:p.value})));hold.setData(curve.map(p=>({time:p.date,value:p.hold})));
  chart.timeScale().fitContent();
  return()=>{if(alive(chart)){chart.removeSeries(mine);chart.removeSeries(hold);}};
 },[chart,curve]);
 return <figure className="tv"><figcaption><span className="legend" style={{'--c':t('#111111')}}>Strategy value ₹</span><span className="legend" style={{'--c':t(GREY)}}>Buy and hold ₹</span></figcaption><div ref={box} style={{height}} role="img" aria-label="Strategy value compared with buying and holding"/></figure>;
}

// One line over time: closing prices, with the value under the cursor reported back.
export function TrendChart({data,onHover,height=230,label}){
 const box=useRef(null),chart=useChart(box,false),t=shade(useDark());
 useEffect(()=>{
  if(!alive(chart))return;
  const color=t(data.length&&data.at(-1).value<data[0].value?DOWN:UP);
  const s=chart.addSeries(AreaSeries,{lineColor:color,topColor:color+'2e',bottomColor:color+'00',lineWidth:2,priceLineVisible:false});
  s.setData(data);chart.timeScale().fitContent();
  const move=e=>{const p=e.seriesData.get(s);onHover?.(p?{time:p.time,value:p.value}:null);};
  chart.subscribeCrosshairMove(move);
  return()=>{if(alive(chart)){chart.unsubscribeCrosshairMove(move);chart.removeSeries(s);}};
 },[chart,data,onHover]);
 return <figure className="tv"><div ref={box} style={{height}} role="img" aria-label={label}/></figure>;
}
