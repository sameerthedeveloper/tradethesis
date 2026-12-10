import test from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../src/library.mjs';
import {toPine,starter} from '../src/pine.mjs';
// Ten days of 15-minute candles, 09:15 to 15:15.
const bars=[];
for(let d=1;d<=10;d++)for(let i=0;i<25;i++){
 const t=Date.parse(`2026-11-${String(d).padStart(2,'0')}T09:15:00+05:30`)+i*900000,c=100+d+i*.1;
 bars.push({t,o:c,h:c+.2,l:c-.2,c,v:1000});
}
const always={id:'x',params:[],signals:()=>({warmup:1,buy:()=>true,sell:()=>false})};
test('intraday trades open and close the same day, on time',()=>{
 const r=run(bars,always,{intraday:true,capital:10000});
 assert.ok(r.trades>=9);
 for(const t of r.ledger){
  assert.equal(t.in.slice(0,10),t.out.slice(0,10),'held overnight');
  assert.ok(t.in.slice(11)<'14:45','bought too late');
  assert.equal(t.reason,'day end');
  assert.equal(t.out.slice(11),'15:00');
 }
 assert.equal(r.open,null);
 assert.equal(r.curve.length,10);
 assert.ok(r.candles.every((c,i)=>!i||c.time>r.candles[i-1].time));
});
test('a day with missing late candles still does not carry overnight',()=>{
 const gappy=bars.filter(b=>!(new Date(b.t).getUTCDate()===3&&new Date(b.t).getUTCHours()>=6));
 const r=run(gappy,always,{intraday:true,capital:10000});
 assert.ok(r.ledger.every(t=>t.in.slice(0,10)===t.out.slice(0,10)));
});
test('daily mode still holds across days, and intraday Pine squares off',()=>{
 assert.equal(run(bars,always,{capital:10000}).trades,0);
 assert.match(toPine(starter,10000,true),/strategy\.close_all\(immediately=true\)/);
 assert.doesNotMatch(toPine(starter,10000),/close_all/);
});
