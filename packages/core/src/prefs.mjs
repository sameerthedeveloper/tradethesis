// Your defaults, kept in this browser.
export const factory={capital:10000,symbol:'RELIANCE',style:'1D',source:'auto',useClaude:true,terse:true};
export function cleanPrefs(p){
 const capital=Math.round(Number(p?.capital)),symbol=String(p?.symbol??'').trim().toUpperCase();
 return {
  capital:capital>=100&&capital<=1e9?capital:factory.capital,
  symbol:/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(symbol)?symbol:factory.symbol,
  style:['1D','5m','15m','30m'].includes(p?.style)?p.style:factory.style,
  source:['auto','groww','demo'].includes(p?.source)?p.source:factory.source,
  useClaude:typeof p?.useClaude==='boolean'?p.useClaude:factory.useClaude,
  terse:typeof p?.terse==='boolean'?p.terse:factory.terse
 };
}
export function getPrefs(storage=globalThis.localStorage){
 try{return cleanPrefs(JSON.parse(storage.getItem('algo-settings')));}catch{return {...factory};}
}
export function savePrefs(patch,storage=globalThis.localStorage){
 const next=cleanPrefs({...getPrefs(storage),...patch});
 try{storage.setItem('algo-settings',JSON.stringify(next));}catch{}
 return next;
}
