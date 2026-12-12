import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readAll,write} from '../src/db.mjs';
import {pull,changes,mark} from '../src/sync.mjs';

test('database file keeps values and remembers deletions',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tt-db-'));
 try{
  process.env.ALGO_DATA_DIR=dir;
  write({'algo-chats':'[]','algo-mine':'[1]'});
  write({'algo-mine':null});
  assert.deepEqual({...readAll()},{'algo-chats':'[]','algo-mine':null});
 }finally{delete process.env.ALGO_DATA_DIR;await rm(dir,{recursive:true,force:true});}
});
test('sync: an empty or reset database never deletes what the browser has',()=>{
 const mine={'algo-settings':'{"a":1}'};
 const r=pull(mine,{},{'algo-settings':mark(mine['algo-settings'])});
 assert.deepEqual([r.set,r.remove],[{},[]]);
 assert.deepEqual(changes(mine,r.marks),mine);
});
test('sync: a new browser receives everything',()=>{
 const r=pull({},{'algo-settings':'{}','algo-mine':null},{});
 assert.deepEqual(r.set,{'algo-settings':'{}'});
 assert.deepEqual(changes(r.set,r.marks),{});
});
test('sync: whoever changed since the last sync wins',()=>{
 const marks={'algo-builder':mark('old')};
 assert.deepEqual(pull({'algo-builder':'old'},{'algo-builder':'theirs'},marks).set,{'algo-builder':'theirs'});
 const kept=pull({'algo-builder':'mine'},{'algo-builder':'theirs'},marks);
 assert.deepEqual(kept.set,{});
 assert.deepEqual(changes({'algo-builder':'mine'},kept.marks),{'algo-builder':'mine'});
 assert.deepEqual(pull({'algo-builder':'old'},{'algo-builder':null},marks).remove,['algo-builder']);
});
test('sync: chats from two browsers are joined, and deleting is sent up',()=>{
 const mine={'algo-chats':'[{"id":"b"}]'},r=pull(mine,{'algo-chats':'[{"id":"a"}]'},{});
 assert.equal(r.set['algo-chats'],'[{"id":"a"},{"id":"b"}]');
 assert.deepEqual(changes(r.set,r.marks),r.set);
 assert.deepEqual(changes({},{'algo-chats':mark('[]')}),{'algo-chats':null});
 assert.deepEqual(changes({'algo-theme':'dark'},{}),{});
});
