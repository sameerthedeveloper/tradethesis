import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readWhen,readTimes} from '../src/when.mjs';
import {literal,validate} from '../src/planner.mjs';
import {parseCommand} from '../src/skills.mjs';
const today='2026-12-10';
const range=s=>{const w=readWhen(s,today);return [w.from,w.to];};

test('"for an year" is understood end to end',()=>{
 const {plan,questions}=validate(literal('Backtest SPAL, 10 shares, for an year. ',today),today);
 assert.deepEqual(questions,[]);
 assert.equal(plan.stock,'SPAL');assert.equal(plan.quantity,10);assert.equal(plan.from,'2025-12-10');assert.equal(plan.to,today);
});
test('relative periods',()=>{
 for(const [text,from] of [['for a year','2025-12-10'],['last 6 months','2026-06-10'],['over the past two weeks','2026-11-26'],['for 90 days','2026-09-11'],['past month','2026-11-10'],['this year','2026-01-01'],['this week','2026-12-07'],['since March','2026-03-01'],['since 5 January','2026-01-05'],['1 year','2025-12-10']])assert.deepEqual(range(text),[from,today],text);
 assert.deepEqual(range('in November'),['2026-11-01','2026-11-30']);
 assert.deepEqual(range('yesterday'),['2026-12-09',undefined]);
 assert.deepEqual(range('today'),['2026-12-10',undefined]);
});
test('written dates, with or without a year',()=>{
 assert.deepEqual(range('from 1st Jan 2026 to March 31, 2026'),['2026-01-01','2026-03-31']);
 assert.deepEqual(range('on 10th December'),['2026-12-10',undefined]);
 assert.deepEqual(range('on 25 Dec'),['2025-12-25',undefined]);
});
test('strategy names are not mistaken for periods',()=>{
 assert.deepEqual(range('Backtest TCS using 20-day breakout'),[undefined,undefined]);
 assert.deepEqual(range('Backtest TCS using the 20 day moving average'),[undefined,undefined]);
});
test('clock times in several forms',()=>{
 assert.deepEqual(readTimes('from 9:30 to 11:30'),['9:30','11:30']);
 assert.deepEqual(readTimes('9am to 1.30 pm'),['9:00 AM','1:30 PM']);
});
test('skill commands accept written dates',()=>{
 assert.equal(parseCommand('/trade SPAL 10000 yesterday',today).date,'2026-12-09');
 const c=parseCommand('/entry SPAL 2 Dec',today);assert.equal(c.date,'2026-12-02');assert.deepEqual(c.symbols,['SPAL']);
});
