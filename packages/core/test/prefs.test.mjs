import test from 'node:test';
import assert from 'node:assert/strict';
import {getPrefs,savePrefs,cleanPrefs,factory} from '../src/prefs.mjs';
test('settings are saved, and bad values fall back to safe ones',()=>{
 const m=new Map(),store={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 assert.deepEqual(getPrefs(store),factory);
 assert.equal(savePrefs({capital:'25000',symbol:'tcs'},store).symbol,'TCS');
 assert.equal(getPrefs(store).capital,25000);
 assert.deepEqual(cleanPrefs({capital:-5,symbol:'<x>',style:'2h',source:'yahoo',useClaude:'yes'}),factory);
 m.set('algo-settings','not json');assert.deepEqual(getPrefs(store),factory);
 assert.deepEqual(getPrefs(undefined),factory);
});
