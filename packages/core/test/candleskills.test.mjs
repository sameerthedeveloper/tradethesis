import {test} from 'node:test';
import assert from 'node:assert/strict';
import {candleSkills,tally,SKILLS} from '../src/candleskills.mjs';

const open=Date.parse('2026-12-11T09:15:00Z')/1000;
const bar=(i,close,extra={})=>({time:open+i*300,open:close-.2,high:close+.3,low:close-.5,close,volume:1000,...extra});
const range=[bar(0,100),bar(1,101),bar(2,100.5)];
const get=(skills,id)=>skills.find(s=>s.id===id);

test('every candle gets all eleven skills',()=>{
 const s=candleSkills({symbol:'X',session:range,capital:10000});
 assert.deepEqual(s.map(x=>x.id),SKILLS.map(x=>x[0]));assert.equal(s.length,11);
 assert.ok(s.every(x=>['positive','neutral','negative'].includes(x.sentiment)&&x.title&&x.why));
 assert.equal(get(s,'entry').title,'No breakout yet');assert.equal(get(s,'size').title,'No trade to judge');
});
test('a breakout candle sets the stop, size and risk check',()=>{
 const s=candleSkills({symbol:'X',session:[...range,bar(3,102)],capital:100000});
 assert.equal(get(s,'entry').sentiment,'positive');assert.match(get(s,'size').title,/shares/);assert.equal(get(s,'risk').title,'Passes');
 assert.equal(get(s,'odds').title,'Not enough history');
});
test('a later candle that falls through the stop says so',()=>{
 const s=candleSkills({symbol:'X',session:[...range,bar(3,102),bar(4,98)],capital:100000});
 assert.equal(get(s,'exit').title,'Stop broken');assert.equal(get(s,'entry').sentiment,'negative');
});
test('a candle that crosses a saved alert is flagged',()=>{
 const s=candleSkills({symbol:'X',session:[...range,bar(3,102)],capital:10000,alerts:[{symbol:'X',side:'above',price:102},{symbol:'Y',side:'above',price:1}]});
 assert.equal(get(s,'alerts').title,'Alert level crossed');
});
test('idle skills are left out of the count',()=>{
 const t=tally(candleSkills({symbol:'X',session:range,capital:10000}));
 assert.ok(t.up+t.down+t.flat<11);
});
