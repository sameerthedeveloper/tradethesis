import test from 'node:test';
import assert from 'node:assert/strict';
import {chatTitle} from '../src/title.mjs';
test('chat titles describe the first question',()=>{
 for(const [query,title] of [
  ['/news RELIANCE','RELIANCE news'],
  ['/trade SPAL 10000 02/12/2026','SPAL day-trade ticket'],
  ['/scan SPAL, RELIANCE, TCS','SPAL, RELIANCE, TCS scan'],
  ['/alerts SPAL above 250','SPAL price alert'],
  ['/broker','Paper order'],
  ['Backtest RELIANCE, 10 shares, for a year.','RELIANCE backtest'],
  ['Backtest ₹5,000 of NSE:GOLDBEES last month','GOLDBEES backtest'],
  ['can you tell me what a stop loss is?','What a stop loss is'],
  ['','New chat']
 ])assert.equal(chatTitle(query),title,query);
 assert.ok(chatTitle('why does the opening range breakout lose money on days when the market is flat').length<=49);
});
