// Numbers the dashboard shows for one stock, from its daily bars.
const change=(bars,back)=>{const from=bars.at(-1-Math.min(back,bars.length-1))?.close;return from?(bars.at(-1).close/from-1)*100:null;};
export const ranges=[['1M',21],['3M',63],['6M',126],['1Y',250],['3Y',750]];
export function stats(symbol,bars){
 return {symbol,last:bars.at(-1).close,day:change(bars,1),month:change(bars,21),year:change(bars,250),spark:bars.slice(-30).map(b=>b.close)};
}
export function sortRows(rows,key,down){
 return [...rows].sort((a,b)=>{
  if(key==='symbol')return (down?-1:1)*a.symbol.localeCompare(b.symbol);
  // Stocks still loading or without data stay at the bottom either way.
  if(a[key]==null||b[key]==null)return (a[key]==null)-(b[key]==null);
  return down?b[key]-a[key]:a[key]-b[key];
 });
}
