// Small formatting helpers shared by the Nifty options screens.
export const money=n=>(n<0?'−₹':'₹')+Math.abs(Math.round(n)).toLocaleString('en-IN');
export const signed=n=>(n>0?'+':'')+money(n);
export const num=(n,d=2)=>n==null?'—':Number(n).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
export const compact=n=>n==null?'—':Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:1}).format(n);
export const tone=n=>n>0?'up':n<0?'down':'';
export const short=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'UTC'});
