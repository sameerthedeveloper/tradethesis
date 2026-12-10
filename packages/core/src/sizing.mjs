// Position sizing and risk limits. No server imports, so the browser can recalculate live.
// Estimated intraday equity charges for one buy and one sell, in rupees.
export function charges(qty,buy,sell){
 const b=qty*buy,s=qty*sell,turnover=b+s;
 const brokerage=Math.min(20,b*.0003)+Math.min(20,s*.0003),exchange=turnover*.0000297,sebi=turnover*.000001;
 return brokerage+s*.00025+exchange+sebi+b*.00003+.18*(brokerage+exchange+sebi);
}

// Largest quantity that respects 1% loss, 75% position and 10% cash buffer.
export function positionSize(plan,capital){
 const maxLoss=capital*.01,byPosition=Math.floor(capital*.75/plan.entry),byCash=Math.floor(capital*.9/plan.entry);
 let byLoss=Math.floor(maxLoss/plan.risk);
 while(byLoss>0&&byLoss*plan.risk+charges(byLoss,plan.entry,plan.stop)>maxLoss)byLoss--;
 const qty=Math.max(0,Math.min(byLoss,byPosition,byCash));
 const limit=qty===byLoss?'1% loss limit':qty===byPosition?'75% position cap':'cash buffer';
 const fees=qty?charges(qty,plan.entry,plan.stop):0;
 return {qty,limit,value:qty*plan.entry,fees,maxLoss:qty*plan.risk+fees,gain:qty?qty*(plan.target-plan.entry)-charges(qty,plan.entry,plan.target):0,allowedLoss:maxLoss};
}

export function riskCheck(entry,plan,size,capital){
 const rupees=n=>'₹'+n.toFixed(0),rr=(plan.target-plan.entry)/plan.risk;
 const checks=[
  {name:'Whole shares',ok:size.qty>=1,detail:size.qty+' shares'},
  {name:'Entry window 09:30–14:45',ok:entry.minute>=570&&entry.minute<=885,detail:entry.time},
  {name:'Stop below entry',ok:plan.stop<plan.entry,detail:'₹'+plan.stop},
  {name:'Loss within 1% of capital',ok:size.qty>=1&&size.maxLoss<=size.allowedLoss+.01,detail:rupees(size.maxLoss)+' of '+rupees(size.allowedLoss)},
  {name:'Reward at least equals risk',ok:rr>=1,detail:rr.toFixed(1)+' : 1'},
  {name:'Position within 75% of capital',ok:size.value<=capital*.75+.01,detail:rupees(size.value)},
  {name:'Order at least ₹100',ok:size.value>=100,detail:rupees(size.value)}
 ];
 return {pass:checks.every(c=>c.ok),checks};
}

