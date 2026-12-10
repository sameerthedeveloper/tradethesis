'use client';
import {useEffect,useState} from 'react';
import Icon from './icons';

// NSE trades 09:15–15:30 IST on weekdays. Exchange holidays are not known here.
export function MarketClock(){
 const [now,setNow]=useState(null);
 useEffect(()=>{const tick=()=>setNow(new Date(Date.now()+19800000));tick();const t=setInterval(tick,15000);return()=>clearInterval(t);},[]);
 if(!now)return null;
 const minute=now.getUTCHours()*60+now.getUTCMinutes(),open=now.getUTCDay()%6!==0&&minute>=555&&minute<930;
 return <span className={'clock '+(open?'open':'')} title="Based on regular NSE hours. Holidays are not checked."><i/>{open?'Market hours':'Market closed'}<b>{now.toISOString().slice(11,16)} IST</b></span>;
}

const cards=[
 ['grid','Backtest an idea','Compare strategies on a year of RELIANCE',a=>a.fill('Backtest RELIANCE, 10 shares, for a year.')],
 ['trade','Day-trade ticket','Entry, stop, target, size and odds',a=>a.skill('trade')],
 ['news','News sentiment','Which way this week’s headlines lean',a=>a.skill('news')],
 ['scan','Scan a watchlist','Find today’s breakouts and pullbacks',a=>a.skill('scan')],
 ['chart','Open Superchart','Indicators, drawing tools, live price',a=>a.view('chart')],
 ['code','Build a strategy','Describe it in words, test it, export Pine',a=>a.view('builder')]
];

export default function Welcome({actions}){
 return <div className="home">
  <p className="eyebrow">Paper trading · Indian equities</p>
  <h1>Test it on paper<br/><em>before</em> it costs you.</h1>
  <svg className="spark" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44 L38 40 L66 47 L101 31 L132 36 L168 22 L196 29 L231 25 L262 41 L298 33 L331 37 L365 18 L402 24 L436 12 L470 21 L507 15 L540 19 L572 7 L600 10" pathLength="1"/></svg>
  <p className="lede">Ask in your own words, or pick a place to start.</p>
  <div className="tiles">{cards.map(([icon,title,text,go],i)=><button key={title} style={{'--i':i}} onClick={()=>go(actions)}><span><Icon name={icon} size={20}/></span><b>{title}</b><small>{text}</small><Icon name="external" size={14}/></button>)}</div>
 </div>;
}
