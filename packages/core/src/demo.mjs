export function demoRows(interval){
 let seed=8931,previous=100;const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const rows=[];
 for(let d=1;d<=107;d++){
  const date=new Date(Date.UTC(2025,7,d));if([0,6].includes(date.getUTCDay()))continue;const day=date.toISOString().slice(0,10);
  let p=previous+(r()-.5)*1.4,open=p,high=p,low=p,vol=0;
  for(let i=0;i<69;i++){const o=p,c=Math.max(5,o+(r()-(d%32<13?.58:.39))*.68),h=Math.max(o,c)+r()*.2,l=Math.min(o,c)-r()*.2,v=Math.round(2000+r()*8000);p=c;high=Math.max(high,h);low=Math.min(low,l);vol+=v;const m=555+i*5;
   if(interval==='5minute')rows.push([day+'T'+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+':00',o,h,l,c,v]);
  }previous=p;
  if(interval==='1day')rows.push([day+'T09:15:00',open,high,low,p,vol]);
 }return rows;
}
