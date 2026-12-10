import test from 'node:test';
import assert from 'node:assert/strict';
import {needsParams,fromChartPrompt,forms} from '../src/params.mjs';
test('asks only when something is missing',()=>{
 for(const t of ['/trade','/trade SPAL','/news','/alerts SPAL','/alerts SPAL above','/broker SPAL','/scan','backtest'])assert.ok(needsParams(t),t);
 for(const t of ['/trade SPAL 10000','/trade SPAL 10000 02/12/2026','/news RELIANCE','/entry SPAL','/scan SPAL, TCS','/alerts','/alerts SPAL above 250','/alerts clear SPAL','/broker','/broker approve','/help','Backtest SPAL, 10 shares, for a year','what is RSI?'])assert.equal(needsParams(t),null,t);
});
test('keeps what was already typed',()=>{
 assert.deepEqual(needsParams('/trade spal').values,{symbol:'SPAL'});
 assert.deepEqual(needsParams('/alerts SPAL above').values,{symbol:'SPAL',side:'above'});
});
test('chart prompts use the charted stock unless another is named',()=>{
 assert.deepEqual(fromChartPrompt('news','RELIANCE'),{name:'news',values:{symbol:'RELIANCE'}});
 assert.deepEqual(fromChartPrompt('trade with 25000','RELIANCE'),{name:'trade',values:{capital:'25000',symbol:'RELIANCE'}});
 assert.deepEqual(fromChartPrompt('alert below 1250','TCS'),{name:'alerts',values:{price:'1250',side:'below',symbol:'TCS'}});
 assert.equal(fromChartPrompt('news for INFY','TCS').values.symbol,'INFY');
 assert.equal(fromChartPrompt('why did it fall?','TCS'),null);
});
test('every form builds a command that needs nothing more',()=>{
 const v={symbol:'SPAL',symbols:'SPAL, TCS',capital:'10000',quantity:'10',period:'1 year',side:'above',price:'250',date:''};
 for(const [name,f] of Object.entries(forms))assert.equal(needsParams(f.make(v)),null,name);
});
