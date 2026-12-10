// Draws the report as a real PDF in the browser. The built-in PDF fonts have no ₹ sign, so amounts use "Rs".
const INK=[14,14,14],MUTED=[110,110,110],LINE=[225,225,222],UP=[26,122,80],DOWN=[168,67,58],GREY=[150,150,150];
const tone={positive:UP,neutral:GREY,negative:DOWN};
const signed=n=>n==null?'-':(n>=0?'+':'')+n.toFixed(1)+'%';
const rs=n=>'Rs '+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
export const plain=s=>String(s??'').replace(/₹\s?/g,'Rs ').replace(/\[([^\]]+)\]\(([^)]*)\)/g,'$1').replace(/[*`#]/g,'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—−]/g,'-').replace(/…/g,'...').replace(/[→▲▼●]/g,'').replace(/×/g,'x').replace(/[^\x20-\x7e\xa0-\xff\n]/g,'');

export function buildPdf(jsPDF,r){
 const doc=new jsPDF({unit:'mm',format:'a4'}),W=210,M=16,wide=W-M*2;
 let y=M;
 const room=need=>{if(y+need>280){doc.addPage();y=M+4;}};
 const font=(size,{face='helvetica',style='normal',color=INK}={})=>{doc.setFont(face,style);doc.setFontSize(size);doc.setTextColor(...color);};
 const rule=(weight=.2,color=LINE)=>{doc.setDrawColor(...color);doc.setLineWidth(weight);doc.line(M,y,W-M,y);};
 const para=(text,{size=9.5,color=INK,indent=0,gap=1.5}={})=>{
  font(size,{color});
  for(const line of doc.splitTextToSize(plain(text),wide-indent)){room(size*.5);doc.text(line,M+indent,y);y+=size*.47;}
  y+=gap;
 };
 const heading=text=>{room(28);y+=6;font(17,{face:'times'});doc.text(plain(text),M,y);y+=2.5;rule(.5,INK);y+=6;};
 const table=(columns,rows)=>{
  const draw=(cells,head,colors=[])=>{
   room(7);let x=M;
   cells.forEach((cell,i)=>{const [,w,right]=columns[i];font(head?7.5:8.5,{style:head||i===0?'bold':'normal',color:head?MUTED:colors[i]??INK});doc.text(plain(cell),right?x+w-1:x+1,y,{align:right?'right':'left'});x+=w;});
   y+=2.2;rule();y+=4.2;
  };
  draw(columns.map(c=>c[0].toUpperCase()),true);
  for(const row of rows)draw(row.cells,false,row.colors);
 };
 // lines: [{values, color, dashed, name}]
 const chart=(lines,dates,height=52)=>{
  room(height+14);
  const all=lines.flatMap(l=>l.values).filter(v=>v!=null),min=Math.min(...all),max=Math.max(...all),span=max-min||1,left=M+18,w=wide-18;
  for(let i=0;i<=4;i++){const gy=y+height*i/4;doc.setDrawColor(...LINE);doc.setLineWidth(.15);doc.line(left,gy,W-M,gy);font(7,{color:MUTED});doc.text(Math.round(max-span*i/4).toLocaleString('en-IN'),left-2,gy+1,{align:'right'});}
  for(const l of lines){
   doc.setDrawColor(...l.color);doc.setLineWidth(.45);doc.setLineDashPattern(l.dashed?[1.2,1]:[],0);
   let previous=null;
   l.values.forEach((v,i)=>{if(v==null){previous=null;return;}const p=[left+w*i/Math.max(1,l.values.length-1),y+height*(max-v)/span];if(previous)doc.line(...previous,...p);previous=p;});
  }
  doc.setLineDashPattern([],0);y+=height+4;
  font(7,{color:MUTED});doc.text(dates[0],left,y);doc.text(dates.at(-1),W-M,y,{align:'right'});y+=4.5;
  let x=left;for(const l of lines){doc.setFillColor(...l.color);doc.rect(x,y-1.6,5,.9,'F');font(7.5,{color:MUTED});doc.text(l.name,x+6.5,y);x+=doc.getTextWidth(l.name)+14;}
  y+=5;
 };
 const bullets=items=>{for(const it of items){room(10);doc.setFillColor(...tone[it.sentiment]??GREY);doc.rect(M,y-2.6,1.1,3.4,'F');para(it.title,{indent:4,gap:0});if(it.why)para(`${it.sentiment[0].toUpperCase()+it.sentiment.slice(1)}: ${it.why}`,{indent:4,size:8,color:MUTED,gap:0});y+=2.2;}};

 doc.setFillColor(...INK);doc.rect(0,0,W,3,'F');
 y=18;font(8,{color:MUTED,style:'bold'});doc.text('TRADETHESIS  /  RESEARCH REPORT',M,y);doc.text(r.date,W-M,y,{align:'right'});
 y+=13;font(30,{face:'times'});doc.text(plain(r.symbol),M,y);
 y+=7;font(11,{color:MUTED});doc.text(plain(r.company),M,y);
 font(18,{style:'bold'});doc.text(rs(r.price.last),W-M,y-4,{align:'right'});font(8,{color:MUTED});doc.text('close on '+r.price.asOf+'  /  '+r.source,W-M,y+1,{align:'right'});
 y+=6;rule(.8,INK);y+=8;
 for(const s of r.summary){
  // Measure with the size it will be drawn in, or long lines overrun the margin.
  font(9.5);const lines=doc.splitTextToSize(plain(s.text),wide-38);
  room(lines.length*4.5+6);doc.setFillColor(...tone[s.sentiment]);doc.rect(M,y-3.2,1.4,lines.length*4.5+1,'F');
  font(10,{style:'bold'});doc.text(s.area,M+4,y);font(9.5);doc.text(lines,M+36,y);y+=lines.length*4.5+4;
 }

 heading('1. Backtest');
 para(`Seven published strategies, each starting with ${rs(r.capital)}, on daily candles with 0.15% cost per side. ${r.tests.rows[0].from} to ${r.tests.rows[0].to}.`,{color:MUTED,size:8.5,gap:3});
 table([['Strategy',64],['3 years',22,true],['Hold',20,true],['Last year',22,true],['Worst fall',22,true],['Trades',14,true],['Winners',14,true]],
  r.tests.rows.map(x=>({cells:[x.name,signed(x.returnPct),signed(x.holdPct),signed(x.lastYear),'-'+x.drawdown.toFixed(1)+'%',String(x.trades),x.winRate==null?'-':x.winRate.toFixed(0)+'%'],colors:[null,x.returnPct<0?DOWN:UP,null,x.lastYear<0?DOWN:UP]})));
 y+=3;room(70);font(10,{style:'bold'});doc.text(plain('Best over 3 years: '+r.tests.best.name),M,y);y+=5;
 chart([{name:'Strategy value (Rs)',values:r.tests.best.curve.map(p=>p.value),color:INK},{name:'Buy and hold (Rs)',values:r.tests.best.curve.map(p=>p.hold),color:GREY,dashed:true}],r.tests.best.curve.map(p=>p.date));
 if(r.tests.best.trades.length){y+=2;table([['Bought',34],['At',30,true],['Sold',42,true],['At',34,true],['Result',38,true]],r.tests.best.trades.map(t=>({cells:[t.in,rs(t.entry),t.out,rs(t.exit),signed(t.pct)],colors:[null,null,null,null,t.pct<0?DOWN:UP]})));}
 para('The best of seven is picked with hindsight. Check the "Last year" column before trusting it.',{size:8,color:MUTED});

 heading('2. Price analysis');
 chart([{name:'Close',values:r.price.series.map(p=>p.close),color:INK},{name:'50-day average',values:r.price.series.map(p=>p.sma50),color:[37,99,201]},{name:'200-day average',values:r.price.series.map(p=>p.sma200),color:[217,119,6]}],r.price.series.map(p=>p.date));
 table([...r.price.returns.map(([k])=>[k,30,true]),['52w high',29,true],['52w low',29,true]],[{cells:[...r.price.returns.map(([,v])=>signed(v)),rs(r.price.high),rs(r.price.low)],colors:r.price.returns.map(([,v])=>v==null?null:v<0?DOWN:UP)}]);
 para(`Yearly volatility: ${r.price.volatility.toFixed(0)}%.`,{size:8.5,color:MUTED,gap:3});
 bullets(r.price.reading);

 heading('3. Fundamentals');
 if(r.fundamentals.items?.length)bullets(r.fundamentals.items);else para(r.fundamentals.markdown||r.fundamentals.error||'Not available.');
 const links=[...(r.fundamentals.markdown??'').matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)].slice(0,8);
 if(links.length){y+=2;font(8.5,{style:'bold'});room(8);doc.text('Sources',M,y);y+=4.5;for(const [,title,url] of links){room(5);font(8,{color:[37,99,201]});doc.textWithLink(doc.splitTextToSize(plain(title),wide)[0],M,y,{url});y+=4.2;}}

 heading('4. News, last 7 days');
 if(r.news.items?.length)bullets(r.news.items.map(n=>({...n,why:[n.source,n.why].filter(Boolean).join(' - ')})));else para(r.news.error||'No headlines found.');

 y+=4;room(18);rule();y+=5;
 para('Research on past data for paper trading. Not investment advice. Fundamentals come from web search and news from Google News; check figures against NSE filings before relying on them.',{size:8,color:MUTED});
 const pages=doc.getNumberOfPages();
 for(let i=1;i<=pages;i++){doc.setPage(i);font(7.5,{color:MUTED});doc.text(`${plain(r.symbol)}  /  page ${i} of ${pages}`,W-M,290,{align:'right'});}
 return doc;
}
