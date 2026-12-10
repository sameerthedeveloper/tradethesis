// Reads a skill result the way the news card reads headlines: each fact is positive, neutral or negative, with a reason.
// No server imports, so the browser can re-read when the capital slider moves.
import {charges} from './sizing.mjs';
const money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const say=(sentiment,title,why)=>({sentiment,title,why});

export function tradeSignals({entry,plan,size,risk,odds}){
 const out=[];
 if(entry.status==='nodata')return [say('neutral','No opening range yet','Nothing to judge for this day.')];
 if(entry.status==='waiting')return [say('neutral','No breakout yet',`Price is ${((entry.high/entry.last-1)*100).toFixed(1)}% below the trigger at ${money(entry.high)}.`)];
 if(entry.status==='none')return [say('negative','Buyers never broke out',`No candle closed above ${money(entry.high)} in time.`)];
 out.push(say('positive','Breakout happened',`Closed above the opening range at ${entry.time}.`));
 if(!plan)return out;
 if(plan.refused)return [...out,say('negative','No sensible plan',plan.refused)];
 const move=(entry.last/plan.entry-1)*100;
 out.push(entry.last>=plan.entry?say('positive','Price held the breakout',`Last price is ${move.toFixed(1)}% above entry.`)
  :entry.last<=plan.stop?say('negative','Price fell through the stop',`Last price ${money(entry.last)} is under ${money(plan.stop)}.`)
  :say('negative','Price slipped back',`Last price is ${Math.abs(move).toFixed(1)}% below entry.`));
 const ratio=(plan.target-plan.entry)/plan.risk;
 out.push(say(ratio>=1.5?'positive':'neutral',`Reward is ${ratio.toFixed(1)}× the risk`,`${money(plan.target-plan.entry)} possible for ${money(plan.risk)} at stake per share.`));
 if(size&&!size.qty)out.push(say('negative','Too expensive for this capital','One share would break the 1% loss limit.'));
 if(size?.qty){
  const gross=size.qty*(plan.target-plan.entry),share=charges(size.qty,plan.entry,plan.target)/gross*100;
  out.push(say(share>20?'negative':share>10?'neutral':'positive',`Charges take ${share.toFixed(0)}% of the gain`,share>20?'A small order pays proportionally more.':'Costs are a modest slice of the target.'));
 }
 if(risk){
  const failed=risk.checks.filter(c=>!c.ok);
  out.push(failed.length?{...say('negative',`${failed.length} safety limit${failed.length>1?'s':''} broken`,failed.map(c=>c.name).join(', ')+'.'),dealbreaker:true}:say('positive','Safety limits pass',`All ${risk.checks.length} checks are within limits.`));
 }
 if(odds&&!odds.refused){
  out.push(say(odds.target>odds.stop?'positive':'negative',odds.target>odds.stop?'Target hit more than stop':'Stop hit more than target',`${odds.target.toFixed(0)}% reached target, ${odds.stop.toFixed(0)}% hit stop in replays.`));
  out.push({...say(odds.netR>.05?'positive':odds.netR<-.05?'negative':'neutral',odds.netR>0?'Past replays made money':'Past replays lost money',`Average ${odds.netR.toFixed(2)}× the amount risked, after charges.`),dealbreaker:true});
 }
 return out;
}

const bullish=['20-day breakout','Bull flag','Reclaimed 20-day average','Oversold bounce'];
export function scanSignal(r){
 if(r.error)return say('neutral',r.symbol,r.error);
 const thin=r.thin?' Thin trading, so less reliable.':'';
 const good=r.hits.filter(h=>bullish.includes(h));
 if(good.length)return say(r.rsi>75?'neutral':'positive',r.symbol,good.join(' and ')+(r.rsi>75?', but already stretched (RSI '+r.rsi.toFixed(0)+').':'.')+thin);
 if(r.hits.includes('Oversold'))return say('negative',r.symbol,'Falling hard with no bounce yet.'+thin);
 if(r.change<=-2)return say('negative',r.symbol,`Down ${Math.abs(r.change).toFixed(1)}% with no setup.`+thin);
 return say('neutral',r.symbol,'No setup today.'+thin);
}

export function alertSignal(a,now){
 const name=`${a.symbol} ${a.side} ${money(a.price)}`;
 if(a.hit)return say(a.side==='above'?'positive':'negative',name,`Rang at ${money(a.hit.price)}, ${a.hit.at}.`);
 if(!now)return say('neutral',name,'Waiting. No live price right now.');
 const away=Math.abs(a.price/now-1)*100;
 return say('neutral',name,`Now ${money(now)}, ${away.toFixed(1)}% away.${away<1?' Very close.':''}`);
}

export function positionSignal(p,now){
 const name=`${p.qty} × ${p.symbol}`;
 if(!now)return {...say('neutral',name,`Bought at ${money(p.entry)}. No live price right now.`),net:null};
 const net=(now-p.entry)*p.qty-charges(p.qty,p.entry,now);
 const where=p.stop&&now<=p.stop?' Below your planned stop; stops are not automatic.':p.target&&now>=p.target?' Target reached.':'';
 return {...say(net>0?'positive':net<0?'negative':'neutral',name,`Bought ${money(p.entry)}, now ${money(now)}.${where}`),net};
}

// "Mostly" needs more than half. A dealbreaker (broken limit, losing history) is never outvoted.
export function overall(items){
 const count=k=>items.filter(n=>n.sentiment===k).length,up=count('positive'),down=count('negative'),flat=count('neutral'),half=items.length/2;
 let label=up>half?'Mostly positive':down>half?'Mostly negative':flat>half&&up===down?'Mostly neutral':up>down?'Leaning positive':down>up?'Leaning negative':up?'Mixed':'Mostly neutral';
 if(/positive/.test(label)&&items.some(n=>n.dealbreaker&&n.sentiment==='negative'))label='Mixed';
 return {up,down,flat,label,tone:/positive/.test(label)?'good':/negative/.test(label)?'bad':'plain'};
}

// The bullet points of a research answer, without its source links.
export function findings(markdown){
 return markdown.split(/^\W*sources\b.*$/im)[0].split('\n').flatMap(line=>{
  const m=line.match(/^\s*(?:[-*•]|\d+\.)\s+(.{12,})$/);
  return m?[{title:m[1].replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[*`]/g,'').trim()}]:[];
 }).slice(0,14);
}
