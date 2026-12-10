// A small strategy spec that can be edited in the UI, backtested, and written out as Pine Script.
// Safe to import in the browser. No user or model code is ever executed.
export const operands={
 close:{label:'Price (close)'},
 sma:{label:'Simple average',n:20},
 ema:{label:'Exponential average',n:20},
 rsi:{label:'RSI',n:14},
 highest:{label:'Highest high of previous',n:20},
 lowest:{label:'Lowest low of previous',n:10},
 volume:{label:'Volume'},
 volsma:{label:'Average volume',n:20},
 number:{label:'Number',n:30}
};
export const operators={above:'is above',below:'is below',crossUp:'crosses above',crossDown:'crosses below'};
export const starter={name:'My RSI pullback',entry:[{left:{type:'rsi',n:14},op:'below',right:{type:'number',n:35}},{left:{type:'close'},op:'above',right:{type:'sma',n:200}}],exit:[{left:{type:'rsi',n:14},op:'above',right:{type:'number',n:60}}],stopPct:5,targetPct:0};

const clamp=(v,min,max,fallback)=>Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):fallback;
function operand(o){
 if(!o||!Object.hasOwn(operands,o.type))throw Error('The strategy uses something the builder does not support.');
 if(operands[o.type].n===undefined)return {type:o.type};
 return {type:o.type,n:o.type==='number'?clamp(o.n,-1e9,1e9,0):Math.round(clamp(o.n,2,300,operands[o.type].n))};
}
function rules(list,label){
 if(!Array.isArray(list)||!list.length||list.length>6)throw Error('Add between 1 and 6 '+label+' conditions.');
 return list.map(r=>{if(!Object.hasOwn(operators,r?.op))throw Error('Unknown comparison in the strategy.');return {left:operand(r.left),op:r.op,right:operand(r.right)};});
}
export function cleanSpec(s){
 return {name:String(s?.name||'Untitled strategy').replace(/[^\p{L}\p{N} ()&+.,%-]/gu,'').slice(0,60)||'Untitled strategy',entry:rules(s?.entry,'buy'),exit:s?.exit?.length?rules(s.exit,'sell'):[],stopPct:clamp(s?.stopPct,0,50,0),targetPct:clamp(s?.targetPct,0,500,0)};
}

const pineValue=o=>({close:'close',volume:'volume',number:String(o.n),sma:`ta.sma(close, ${o.n})`,ema:`ta.ema(close, ${o.n})`,rsi:`ta.rsi(close, ${o.n})`,highest:`ta.highest(high, ${o.n})[1]`,lowest:`ta.lowest(low, ${o.n})[1]`,volsma:`ta.sma(volume, ${o.n})`})[o.type];
export function toPine(raw,capital=10000,intraday=false){
 const s=cleanSpec(raw),lines=[],names=new Map();
 // Every series gets a variable so crossovers are evaluated on every bar.
 const ref=o=>{if(['close','volume','number'].includes(o.type))return pineValue(o);const key=o.type+o.n;if(!names.has(key)){names.set(key,key);lines.push(`${key} = ${pineValue(o)}`);}return key;};
 const condition=(r,i,prefix)=>{const a=ref(r.left),b=ref(r.right),name=prefix+(i+1);lines.push(`${name} = ${r.op==='above'?`${a} > ${b}`:r.op==='below'?`${a} < ${b}`:r.op==='crossUp'?`ta.crossover(${a}, ${b})`:`ta.crossunder(${a}, ${b})`}`);return name;};
 const buys=s.entry.map((r,i)=>condition(r,i,'buy')),sells=s.exit.map((r,i)=>condition(r,i,'sell'));
 return ['//@version=6',`strategy("${s.name}", overlay=true, initial_capital=${Math.round(capital)}, default_qty_type=strategy.percent_of_equity, default_qty_value=100, commission_type=strategy.commission.percent, commission_value=${intraday?0.05:0.15})`,'',...lines,'',`longSignal = ${buys.join(' and ')}`,`exitSignal = ${sells.join(' or ')||'false'}`,'',...(intraday?['clock = hour(time_close, "Asia/Kolkata") * 60 + minute(time_close, "Asia/Kolkata")','dayEnd = clock >= 915','']:[]),'if longSignal and strategy.position_size == 0'+(intraday?' and clock < 885':''),'    strategy.entry("Long", strategy.long)','if exitSignal and strategy.position_size > 0','    strategy.close("Long")',
  ...(s.stopPct||s.targetPct?['if strategy.position_size > 0','    strategy.exit("Protect", "Long"'+(s.stopPct?`, stop=strategy.position_avg_price * ${+(1-s.stopPct/100).toFixed(4)}`:'')+(s.targetPct?`, limit=strategy.position_avg_price * ${+(1+s.targetPct/100).toFixed(4)}`:'')+')']:[]),...(intraday?['// Square off before the close, filling on this candle.','if dayEnd','    strategy.cancel_all()','    strategy.close_all(immediately=true)']:[])].join('\n')+'\n';
}

const rsi=n=>({type:'rsi',n}),num=n=>({type:'number',n}),ema=n=>({type:'ema',n}),sma=n=>({type:'sma',n}),price={type:'close'};
export const templates=[starter,
 {name:'EMA crossover',entry:[{left:ema(9),op:'crossUp',right:ema(21)}],exit:[{left:ema(9),op:'crossDown',right:ema(21)}],stopPct:4,targetPct:0},
 {name:'20-day breakout',entry:[{left:price,op:'above',right:{type:'highest',n:20}}],exit:[{left:price,op:'below',right:{type:'lowest',n:10}}],stopPct:0,targetPct:0},
 {name:'Volume surge',entry:[{left:{type:'volume'},op:'above',right:{type:'volsma',n:20}},{left:price,op:'crossUp',right:sma(50)}],exit:[{left:price,op:'crossDown',right:sma(50)}],stopPct:6,targetPct:15}
];
export const say=o=>({close:'price',volume:'volume',number:String(o.n),sma:`the ${o.n}-day average`,ema:`the ${o.n}-day EMA`,rsi:`RSI(${o.n})`,highest:`the ${o.n}-day high`,lowest:`the ${o.n}-day low`,volsma:`${o.n}-day average volume`})[o.type];
export function sentence(raw){
 const s=cleanSpec(raw),part=r=>`${say(r.left)} ${operators[r.op]} ${say(r.right)}`;
 const sells=[...s.exit.map(part),...(s.stopPct?[`it falls ${s.stopPct}%`]:[]),...(s.targetPct?[`it gains ${s.targetPct}%`]:[])];
 return `Buy when ${s.entry.map(part).join(' and ')}. ${sells.length?`Sell when ${sells.join(', or ')}.`:'Never sell.'}`;
}
