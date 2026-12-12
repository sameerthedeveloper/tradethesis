import test from 'node:test';
import assert from 'node:assert/strict';
import {topicsFor} from '../src/topics.mjs';

test('what is on screen picks the matching notes',()=>{
 assert.deepEqual(topicsFor('RSI 39 MACD falling'),['relative-strength-index','macd']);
 assert.deepEqual(topicsFor('Iron condor'),['options-strategies-volatility-and-advanced']);
 assert.equal(topicsFor('Bull flag',1)[0],'flags-and-pennants');
 assert.deepEqual(topicsFor('hello'),[]);
});
