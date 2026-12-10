// Tags each headline positive, negative or neutral for the company's shareholders.
const good=/\b(surg\w*|jump\w*|soar\w*|rall(?:y|ies|ied)|gain\w*|rise[sn]?|rising|climb\w*|beat\w*|record|upgrad\w*|outperform\w*|profit (?:up|rises|jumps|grows)|wins?|bags?|approv\w*|buyback|bonus|dividend|expan\w*|growth|bullish|buys?|recover\w*|high)\b/gi;
const bad=/\b(plung\w*|slump\w*|tumbl\w*|crash\w*|fall(?:s|ing|en)?|fell|drop\w*|slid\w*|sink\w*|declin\w*|los(?:s|es|ing)|miss\w*|downgrad\w*|underperform\w*|penalty|fine[ds]?|probe|raid\w*|fraud|default\w*|insolven\w*|resign\w*|sell-?off|wiped|erod\w*|bearish|pressure|drag\w*|low|cuts?|weak\w*)\b/gi;
export function byKeywords(title){
 const score=(title.match(good)?.length??0)-(title.match(bad)?.length??0);
 return {sentiment:score>0?'positive':score<0?'negative':'neutral',why:''};
}
const labels=new Set(['positive','negative','neutral']);
// judge(titles) returns one {sentiment, why} per title. Anything missing or malformed falls back to keywords.
export async function addSentiment(items,judge){
 let judged=[];
 if(judge&&items.length)try{const r=await judge(items.map(n=>n.title));if(Array.isArray(r))judged=r;}catch{}
 let smart=0;
 const out=items.map((n,i)=>{
  const j=judged.find(x=>x?.i===i+1);
  if(j&&labels.has(j.sentiment)){smart++;return {...n,sentiment:j.sentiment,why:String(j.why??'').slice(0,120)};}
  return {...n,...byKeywords(n.title)};
 });
 return {items:out,method:!smart?'keywords':smart===out.length?'claude':'mixed'};
}
