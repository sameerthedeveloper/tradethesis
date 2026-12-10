import test from 'node:test';
import assert from 'node:assert/strict';
import {stats,sortRows} from '../src/dashboard.mjs';
test('dashboard changes are measured from the right day, even with little history',()=>{
 const bars=[100,110,121].map(close=>({close}));
 const s=stats('X',bars);
 assert.equal(s.last,121);assert.equal(s.day.toFixed(1),'10.0');assert.equal(s.year.toFixed(1),'21.0');assert.equal(s.spark.length,3);
});
test('watchlist sorts both ways and keeps stocks without data last',()=>{
 const rows=[{symbol:'B',day:1},{symbol:'C',day:null},{symbol:'A',day:3}];
 assert.deepEqual(sortRows(rows,'day',true).map(r=>r.symbol),['A','B','C']);
 assert.deepEqual(sortRows(rows,'day',false).map(r=>r.symbol),['B','A','C']);
 assert.deepEqual(sortRows(rows,'symbol',false).map(r=>r.symbol),['A','B','C']);
});
