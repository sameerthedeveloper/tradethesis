// Turns written dates and periods ("for an year", "last 6 months", "10th Dec", "yesterday") into YYYY-MM-DD.
const dms=86400000,iso=t=>new Date(t).toISOString().slice(0,10),pad=n=>String(n).padStart(2,'0');
const MONTH='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?';
const monthNo=s=>'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(s.slice(0,3).toLowerCase())/3+1;
const words={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
export function back(today,count,unit){
 if(unit==='day')return iso(Date.parse(today)-count*dms);
 if(unit==='week')return iso(Date.parse(today)-count*7*dms);
 const [y,m,d]=today.split('-').map(Number),months=y*12+m-1-count*(unit==='year'?12:1),year=Math.floor(months/12),month=months-year*12;
 // 31 March minus one month is the last day of February.
 return iso(Date.UTC(year,month,Math.min(d,new Date(Date.UTC(year,month+1,0)).getUTCDate())));
}
// A date written without a year means its most recent occurrence.
const dated=(d,m,y,today)=>{const make=year=>year+'-'+pad(m)+'-'+pad(d);if(y)return make(y);const year=+today.slice(0,4);return make(year)>today?make(year-1):make(year);};

// Removes a written date such as "2 Dec" or "December 2nd" from a string.
export const stripWritten=text=>text.replace(new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?[\\s-]+(?:of\\s+)?'+MONTH+'|\\b'+MONTH+'\\s+\\d{1,2}(?:st|nd|rd|th)?\\b','i'),' ');
export function readWhen(input,today){
 let text=input
  .replace(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+(?:of\\s+)?'+MONTH+'(?:[\\s,-]+(\\d{4}))?','gi'),(_,d,m,y)=>dated(+d,monthNo(m),y,today))
  .replace(new RegExp('\\b'+MONTH+'\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?','gi'),(_,m,d,y)=>dated(+d,monthNo(m),y,today));
 const dates=[...text.matchAll(/\b(?:(\d{4}-\d{2}-\d{2})|(\d{1,2})[\/-](\d{1,2})[\/-](\d{4}))\b/g)].map(m=>m[1]??m[4]+'-'+pad(m[3])+'-'+pad(m[2]));
 const found=(from,to,phrase)=>({from,to,phrase:phrase?.trim()});
 if(dates.length>=2)return found(dates[0],dates[1]);
 if(dates.length===1)return /\bsince\b/i.test(text)?found(dates[0],today,'since '+dates[0]):found(dates[0],undefined);
 let m;
 if((m=text.match(/\b(?:(?:for|over|in|during)\s+)?(?:the\s+)?(?:(?:last|past|previous)\s+)?(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\s-]+(day|week|month|year)s?\b(?![\s-]*(?:high|low|average|breakout|moving|closing|ma\b|sma\b|ema\b|rsi\b))/i))&&/^(?:for|over|in|during|the|last|past|previous)\b|(?:month|year|week)/i.test(m[0])){
  const n=words[m[1].toLowerCase()]??+m[1];if(n>0)return found(back(today,n,m[2].toLowerCase()),today,m[0]);
 }
 if((m=text.match(/\b(?:(?:for|over|in|during)\s+)?(?:the\s+)?(?:last|past|previous)\s+(week|month|year)\b/i)))return found(back(today,1,m[1].toLowerCase()),today,m[0]);
 if((m=text.match(/\bthis\s+(week|month|year)\b|\b(ytd|year to date)\b/i))){
  const unit=m[1]?.toLowerCase()??'year',weekday=(new Date(today).getUTCDay()+6)%7;
  return found(unit==='week'?back(today,weekday,'day'):unit==='month'?today.slice(0,8)+'01':today.slice(0,4)+'-01-01',today,m[0]);
 }
 if((m=text.match(/\byesterday\b/i))){let t=Date.parse(today)-dms;while([0,6].includes(new Date(t).getUTCDay()))t-=dms;return found(iso(t),undefined,m[0]);}
 if((m=text.match(/\btoday\b/i)))return found(today,undefined,m[0]);
 // Whole months: "in November", "since March 2026".
 if((m=text.match(new RegExp('\\b(in|during|since|for)\\s+'+MONTH+'(?:\\s+(\\d{4}))?','i')))){
  const month=monthNo(m[2]);let year=m[3]?+m[3]:+today.slice(0,4);if(!m[3]&&year+'-'+pad(month)+'-01'>today)year--;
  const first=year+'-'+pad(month)+'-01',last=iso(Date.UTC(year,month,0));
  return found(first,m[1].toLowerCase()==='since'||last>today?today:last,m[0]);
 }
 return found(undefined,undefined);
}

// Clock times: 9:30, 9.30am, 9 am, 3pm.
export const readTimes=text=>[...text.matchAll(/\b(\d{1,2}):(\d{2})(?:\s*([ap])\.?m\b\.?)?|\b(\d{1,2})(?:\.(\d{2}))?\s*([ap])\.?m\b/gi)].map(m=>{const ap=m[3]??m[6];return (m[1]??m[4])+':'+(m[2]??m[5]??'00')+(ap?' '+ap.toUpperCase()+'M':'');});
