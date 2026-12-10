import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// A stand-in for Claude Code that logs what it was asked.
const dir=mkdtempSync(join(tmpdir(),'usage-')),log=join(dir,'calls.log'),fake=join(dir,'claude');
writeFileSync(fake,`#!/usr/bin/env node
const fs=require('fs');let input='';process.stdin.on('data',d=>input+=d).on('end',()=>{
 fs.appendFileSync(${JSON.stringify(log)},JSON.stringify({args:process.argv.slice(2),input})+'\\n');
 const n=input.split('\\n').filter(l=>/^\\d+\\. /.test(l)).length;
 const result=n?JSON.stringify(Array.from({length:n},(_,i)=>({i:i+1,sentiment:'neutral',why:'x'}))):'{"reply":"ok"}';
 console.log(JSON.stringify({result,total_cost_usd:0.01,usage:{input_tokens:10,cache_creation_input_tokens:90,output_tokens:20}}));
});
`);
chmodSync(fake,0o755);
process.env.CLAUDE_BIN=fake;process.env.ALGO_DATA_DIR=dir;
const {claudeChat,claudeSentiment,withTerse}=await import('../src/claude.mjs');
const {usage}=await import('../src/usage.mjs');
const calls=()=>readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);

test('caveman mode shortens what is sent and is switched off cleanly',async()=>{
 const history=Array.from({length:8},(_,i)=>({role:'user',text:'x'.repeat(700)+i}));
 assert.equal((await claudeChat('hi',history,'2026-12-10')).reply,'ok');
 await withTerse(false,()=>claudeChat('hi',history,'2026-12-10'));
 const [terse,normal]=calls();
 assert.ok(terse.input.length<normal.input.length/2);
 assert.ok(terse.args.includes('--effort')&&!normal.args.includes('--effort'));
 assert.match(terse.args.at(-1),/caveman/);assert.doesNotMatch(normal.args.at(-1),/caveman/);
});
test('headlines already judged are not sent again, and usage is counted',async()=>{
 const before=calls().length;
 assert.equal((await claudeSentiment('Acme',['A rises','B falls'])).length,2);
 const again=await claudeSentiment('Acme',['A rises','B falls','C new']);
 assert.deepEqual(again.map(x=>x.i).sort(),[1,2,3]);
 const made=calls().slice(before);
 assert.equal(made.length,2);
 assert.ok(made[1].input.includes('C new')&&!made[1].input.includes('A rises'));
 await claudeSentiment('Acme',['A rises']);
 assert.equal(calls().length,before+2);
 const u=await usage();
 assert.equal(u.total.calls,4);assert.equal(u.total.input,400);assert.equal(u.total.output,80);
 assert.ok(u.total.savedTokens>0);
});
