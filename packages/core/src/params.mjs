// Which details each prompt needs, so the app can ask for the missing ones instead of guessing.
const capital=['capital','Capital ₹'],symbol=['symbol','Stock symbol'],date=['date','Day (optional)'];
const ticket=(name,title)=>({title,fields:[symbol,capital,date],make:v=>`/${name} ${v.symbol} ${v.capital}${v.date?' '+v.date:''}`});
const dayOnly=(name,title)=>({title,fields:[symbol,date],make:v=>`/${name} ${v.symbol}${v.date?' '+v.date:''}`});
const lookup=(name,title)=>({title,fields:[symbol],make:v=>`/${name} ${v.symbol}`});
export const forms={
 plan:ticket('plan','Plan for the next working day'),
 nextday:ticket('nextday','Tomorrow’s plan'),
 trade:ticket('trade','Day-trade ticket'),size:ticket('size','Position size'),risk:ticket('risk','Risk check'),odds:ticket('odds','Odds replay'),
 entry:dayOnly('entry','Find entry'),exit:dayOnly('exit','Stop and target'),
 scan:{title:'Daily scan',fields:[['symbols','Stock symbols, comma separated']],make:v=>`/scan ${v.symbols}`},
 report:lookup('report','Full PDF report'),
 news:lookup('news','News sentiment'),analyst:lookup('analyst','Latest results'),insiders:lookup('insiders','Insider activity'),
 alerts:{title:'Price alert',fields:[symbol,['side','When price goes'],['price','Price ₹']],make:v=>`/alerts ${v.symbol} ${v.side} ${v.price}`,list:['/alerts','Show my alerts']},
 broker:{title:'Paper order',fields:[symbol,capital],make:v=>`/broker ${v.symbol} ${v.capital}`,list:['/broker','Show my paper account']},
 backtest:{title:'Backtest',fields:[symbol,['quantity','Shares'],['period','Period']],make:v=>`Backtest ${v.symbol}, ${v.quantity} shares, for ${v.period}.`}
};
const aliases={tomorrow:'nextday',eod:'nextday',aftermarket:'nextday',scanner:'scan',budget:'size',timemachine:'odds',results:'analyst',alert:'alerts'};
const datePattern=/\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|today|yesterday)\b/i;
const skip=new Set(['for','on','capital','rs','inr','above','below','today','yesterday','the','of','with']);

// Pulls whatever the text already says.
export function readValues(name,rest){
 const values={},day=rest.match(datePattern)?.[0];
 const text=rest.replace(datePattern,' ');
 const words=text.split(/[\s,]+/).filter(w=>/^[a-z][a-z0-9&-]{1,19}$/i.test(w)&&!skip.has(w.toLowerCase()));
 const number=text.match(/(?:₹|\brs\.?\s*)?\b(\d[\d,]*(?:\.\d+)?)/i)?.[1].replace(/,/g,'');
 if(day)values.date=day;
 if(words.length){if(name==='scan')values.symbols=words.join(', ').toUpperCase();else values.symbol=words[0].toUpperCase();}
 if(number)values[name==='alerts'?'price':name==='backtest'?'quantity':'capital']=number;
 const side=rest.match(/\b(above|below)\b/i)?.[1];if(side)values.side=side.toLowerCase();
 return values;
}
// Returns {name, values} when a typed prompt lacks something it needs; null means just send it.
export function needsParams(input){
 const m=input.trim().match(/^\/(?:india-)?([a-z]+)\b\s*(.*)$/is)??input.trim().match(/^(backtest)()\s*$/i);
 if(!m)return null;
 const word=m[1].toLowerCase(),name=aliases[word]??word,rest=m[2]??'';
 if(!Object.hasOwn(forms,name)||(name==='backtest'&&rest))return null;
 // These two show your list when used alone, and have their own one-word actions.
 if(forms[name].list&&(!rest.trim()||/^(clear|approve|cancel|flatten|status|list)\b/i.test(rest.trim())))return null;
 const v=readValues(name,rest);
 const complete=name==='scan'?v.symbols:name==='alerts'?v.symbol&&v.side&&v.price:v.symbol&&(!forms[name].fields.includes(capital)||v.capital);
 return complete?null:{name,values:v};
}
// On the chart, plain words work too: "news", "trade 25000", "alert above 1300".
export function fromChartPrompt(text,current){
 const m=text.trim().match(/\b(nextday|tomorrow|plan|backtest|trade|scan|entry|exit|size|risk|odds|news|results|analyst|insiders|alerts?|broker)\b/i);
 if(!m)return null;
 const word=m[1].toLowerCase(),name=aliases[word]??word;
 const rest=(text.slice(0,m.index)+text.slice(m.index+m[0].length)).replace(/^\s*\//,'');
 // Only an all-capitals word counts as another stock; otherwise the chart's own symbol is used.
 const typed=rest.match(/\b[A-Z][A-Z0-9&-]{1,19}\b/)?.[0];
 const v=readValues(name,rest);delete v.symbol;delete v.symbols;
 return {name,values:{...v,...(name==='scan'?{symbols:typed??current}:{symbol:typed??current})}};
}
export const defaults={capital:'10000',quantity:'10',period:'1 year',side:'above',date:''};
