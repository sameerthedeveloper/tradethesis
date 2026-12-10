import test from 'node:test';
import assert from 'node:assert/strict';
import {interpret,stockWord,amounts} from '../src/smart.mjs';
test('plain words become commands',()=>{
 const cases={'news on reliance':'/news RELIANCE','show me tcs news':'/news TCS','trade spal with 10k':'/trade SPAL 10000','size infy ₹1.5 lakh':'/size INFY 150000',
  'tcs results':'/analyst TCS','alert tcs above 2700':'/alerts TCS above 2700','notify me when infy goes below 1200':'/alerts INFY below 1200',
  'scan infy, tcs and spal':'/scan INFY, TCS, SPAL','trade spal 10000 02/12/2026':'/trade SPAL 10000 02/12/2026','news':'/news','show my alerts':'/alerts'};
 for(const [text,command] of Object.entries(cases))assert.equal(interpret(text),command,text);
 assert.equal(interpret('news on it','SPAL'),'/news SPAL');
});
test('questions and sentences are left alone',()=>{
 for(const t of ['why did reliance fall?','what is a good entry strategy','risk management basics','Backtest SPAL, 10 shares, for a year','news about the new tax rules','/news TCS','hello'])assert.equal(interpret(t),null,t);
});
test('suggests stocks only while naming one',()=>{
 assert.equal(stockWord('news on reli'),'reli');
 assert.equal(stockWord('/trade SP'),'SP');
 assert.equal(stockWord('why did reli'),'');
 assert.equal(stockWord('alert tcs above'),'');
 assert.equal(amounts('₹25,000 and 2k'),'25000 and 2000');
});
