// The AI Shariah screen. The AI only gathers facts; pass or fail is decided here, by fixed limits.
// Limits follow AAOIFI Shariah Standard 21 as it is commonly applied. Scholars and indices differ.
export const LIMITS=Object.freeze({debt:30,deposits:30,impure:5});
const amount=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const text=(v,max)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,max);
function ratio(id,label,part,whole){
 const limit=LIMITS[id],value=part!=null&&whole>0?Math.round(part/whole*1000)/10:null;
 return {id,label,value,limit,status:value==null?'unknown':value<limit?'pass':'fail'};
}
export function judgeScreen(raw){
 if(!raw||typeof raw!=='object'||!raw.business)throw Error('The AI did not return a screen. Try again.');
 const status=['pass','fail'].includes(raw.business.status)?raw.business.status:'unknown';
 const cap=amount(raw.marketCapCr);
 const checks=[
  ratio('debt','Interest-bearing debt ÷ market value',amount(raw.debtCr),cap),
  ratio('deposits','Interest-earning cash and investments ÷ market value',amount(raw.depositsCr),cap),
  ratio('impure','Interest and other impure income ÷ total income',amount(raw.impureIncomeCr),amount(raw.totalIncomeCr))
 ];
 const all=[status,...checks.map(c=>c.status)];
 const sources=(Array.isArray(raw.sources)?raw.sources:[]).filter(s=>/^https?:\/\//i.test(s?.url??'')).slice(0,5).map(s=>({url:String(s.url).slice(0,400),title:text(s.title,120)||'Source'}));
 return {
  verdict:all.includes('fail')?'fail':all.includes('unknown')||!sources.length?'unclear':'pass',
  business:{status,activity:text(raw.business.activity,500),why:text(raw.business.why,500)},
  checks,period:text(raw.period,60),sources
 };
}
