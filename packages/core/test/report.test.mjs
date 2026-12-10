import test from 'node:test';
import assert from 'node:assert/strict';
import {jsPDF} from 'jspdf';
import {backtests,priceAnalysis,summarise} from '../src/report.mjs';
import {buildPdf,plain} from '../src/report-pdf.mjs';
const bars=Array.from({length:1200},(_,i)=>{const c=500+i*.3+Math.sin(i/17)*40;return {t:Date.parse('2022-01-03T09:15:00+05:30')+i*86400000,o:c-1,h:c+5,l:c-5,c,v:1000};});
test('report ranks backtests, analyses price and makes a PDF',()=>{
 const tests=backtests(bars,10000),price=priceAnalysis(bars);
 assert.ok(tests.rows.length>=5);
 assert.ok(tests.rows.every((r,i)=>!i||r.returnPct<=tests.rows[i-1].returnPct));
 assert.ok(tests.best.curve.length<=162);
 const data={symbol:'DEMO',company:'Demo Ltd',capital:10000,date:'2026-12-10',source:'Synthetic data',tests,price,
  fundamentals:{markdown:'- Profit up ₹100 crore\n\nSources\n- [Filing](https://example.test/a)',items:[{title:'Profit up ₹100 crore',sentiment:'positive',why:'Higher profit'}]},news:{items:[],error:'No headlines.'}};
 data.summary=summarise(data);
 assert.deepEqual(data.summary.map(s=>s.area),['Backtest','Price','Fundamentals','News']);
 const pdf=Buffer.from(buildPdf(jsPDF,data).output('arraybuffer'));
 assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
 assert.ok(pdf.length>5000);
});
test('text the PDF font cannot show is converted',()=>{
 assert.equal(plain('**Up** ₹5 – “good” ▲'),'Up Rs 5 - "good" ');
});
