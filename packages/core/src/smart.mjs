// Reads plain-word requests ("news on reliance", "trade spal with 10k") as commands, without calling Claude.
// Deliberately strict: anything it does not fully understand is sent exactly as typed.
const verbs={plan:'plan',nextday:'nextday',tomorrow:'nextday',report:'report',pdf:'report',news:'news',headlines:'news',trade:'trade',ticket:'trade',scan:'scan',entry:'entry',exit:'exit',size:'size',risk:'risk',odds:'odds',results:'analyst',earnings:'analyst',analyst:'analyst',insider:'insiders',insiders:'insiders',alert:'alerts',alerts:'alerts',notify:'alerts'};
const polite=new Set(['please','show','get','check','run','find','give','set','do','me','my','the','a','an','latest','full','make','generate','download']);
const filler=new Set([...polite,'on','for','of','with','about','at','and','capital','rs','inr','rupees','stock','share','shares','price','when','if','goes','is','in','to']);
const pronouns=new Set(['it','this','that']);
const sides={above:'above',over:'above',crosses:'above',below:'below',under:'below'};
const day=/^(?:today|yesterday|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})$/;
const multiplier={k:1e3,l:1e5,lac:1e5,lakh:1e5,lakhs:1e5,cr:1e7,crore:1e7};

// "plan for tomorrow", "next day levels" and "after market analysis" all mean the same skill.
const planWords=/\b(?:(?:trade |game )?plan\s+(?:for\s+)?(?:tomorrow|(?:the\s+)?next\s+(?:working\s+|trading\s+)?day)|(?:tomorrow['’]s|next[- ]day)\s+(?:trade\s+)?plan)\b/i;
const afterClose=/\b(?:(?:levels|setup|analysis)\s+(?:for\s+)?(?:tomorrow|next[- ]day)|(?:tomorrow(?:['’]s)?|next[- ]day|after[- ]market|post[- ]market|eod)(?:\s+(?:plan|levels|setup|analysis))?)\b/i;

// 10k, 1.5 lakh, ₹25,000
export const amounts=text=>text.replace(/₹\s*/g,'').replace(/(\d),(?=\d)/g,'$1').replace(/\b(\d+(?:\.\d+)?)\s?(k|lakhs?|lac|l|crore|cr)\b/gi,(_,n,unit)=>String(Math.round(n*multiplier[unit.toLowerCase()])));

export function interpret(text,last=''){
 const t=text.trim();
 if(!t||t.startsWith('/')||t.endsWith('?')||t.includes('\n'))return null;
 const words=amounts(t.replace(planWords,'plan').replace(afterClose,'nextday')).toLowerCase().replace(/[.!]+$/,'').split(/[\s,]+/).filter(Boolean);
 if(words.length>10)return null;
 // The action word comes first ("news on tcs") or last ("tcs news").
 const first=words.findIndex(w=>!polite.has(w));
 const at=Object.hasOwn(verbs,words[first])?first:Object.hasOwn(verbs,words.at(-1))?words.length-1:-1;
 if(at<0)return null;
 const name=verbs[words[at]],symbols=[];let number,side,date,pronoun=false;
 for(const [i,w] of words.entries()){
  if(i===at)continue;
  if(day.test(w))date=w;
  else if(/^\d+(\.\d+)?$/.test(w)){if(number)return null;number=w;}
  else if(Object.hasOwn(sides,w))side=sides[w];
  else if(pronouns.has(w))pronoun=true;
  else if(filler.has(w))continue;
  else if(/^[a-z][a-z0-9&-]{1,19}$/.test(w))symbols.push(w.toUpperCase());
  else return null;
 }
 // Two unknown words means it is a sentence, not a request.
 if(name!=='scan'&&symbols.length>1)return null;
 if(!symbols.length&&pronoun&&last)symbols.push(last);
 const takesNumber=['plan','nextday','trade','size','risk','odds','alerts'].includes(name);
 if(number&&!takesNumber)return null;
 const parts=['/'+name,symbols.join(', ')];
 if(name==='alerts')parts.push(side,number);
 else parts.push(number);
 if(['plan','nextday','trade','size','risk','odds','entry','exit'].includes(name))parts.push(date);
 return parts.filter(Boolean).join(' ');
}

// The half-typed stock name at the end of a request, for suggestions. Empty inside ordinary sentences.
export function stockWord(text){
 const m=text.match(/^(?:\/[a-z]+|(?:please |show |get |check |set )?(?:plan|report|pdf|news|trade|ticket|scan|entry|exit|size|risk|odds|results|earnings|analyst|insiders?|alerts?|backtest))\b.*?[\s,]([a-z][a-z0-9&-]+)$/i);
 const w=m?.[1]??'';
 return w.length<2||filler.has(w.toLowerCase())||Object.hasOwn(sides,w.toLowerCase())||pronouns.has(w.toLowerCase())||/^(from|last|past|using|today|yesterday|year|month|week|clear|approve|cancel|flatten|status)/i.test(w)?'':w;
}
