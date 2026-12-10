'use client';
// Daily (hold for days) or intraday (in and out the same day).
export const intradayDefaults={interval:'15m',days:60};
export default function ModeSwitch({value,onChange}){
 const intraday=value.interval!=='1D';
 const group=(label,key,options)=><div className="segment" role="group" aria-label={label}>{options.map(([v,text])=><button type="button" key={v} aria-pressed={value[key]===v} onClick={()=>onChange({...value,[key]:v})}>{text}</button>)}</div>;
 return <div className={'mode '+(intraday?'intraday':'')}>
  <div className="segment lead" role="group" aria-label="Trading style">
   <button type="button" aria-pressed={!intraday} onClick={()=>onChange({...value,interval:'1D'})}>Daily</button>
   <button type="button" aria-pressed={intraday} onClick={()=>onChange({...value,...intradayDefaults})}>Intraday</button>
  </div>
  {intraday&&<>{group('Candle size','interval',[['5m','5m'],['15m','15m'],['30m','30m']])}{group('Test period','days',[[30,'1 month'],[60,'2 months'],[90,'3 months']])}<p>Buys stop at 14:45 and everything is sold by 15:15. Lengths count candles, not days.</p></>}
 </div>;
}
