import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// A stand-in for Codex that records how it was called and answers in Codex's format.
const dir=mkdtempSync(join(tmpdir(),'ai-')),log=join(dir,'call.json'),fake=join(dir,'codex');
writeFileSync(fake,`#!/usr/bin/env node
const fs=require('fs');let input='';process.stdin.on('data',d=>input+=d).on('end',()=>{
 fs.writeFileSync(${JSON.stringify(log)},JSON.stringify({args:process.argv.slice(2),input,env:Object.keys(process.env),cwd:process.cwd()}));
 console.log(JSON.stringify({type:'thread.started'}));
 console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'{"reply":"hello from codex"}'}}));
 console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:50,output_tokens:7}}));
});
`);
chmodSync(fake,0o755);
Object.assign(process.env,{CODEX_BIN:fake,CLAUDE_BIN:join(dir,'missing'),ALGO_DATA_DIR:dir,GROWW_TOTP_SECRET:'x',AUTH_SECRET:'y'});
const {provider,choose,aiStatus,readCodex}=await import('../src/ai.mjs');
const {claudeChat}=await import('../src/claude.mjs');
const {usage}=await import('../src/usage.mjs');

test('uses whichever AI is installed, and respects your choice',()=>{
 assert.equal(provider(),'codex');
 choose('claude');assert.equal(provider(),null);
 choose('off');assert.equal(provider(),null);
 choose('auto');assert.deepEqual(aiStatus().found,{claude:false,codex:true});
 assert.throws(()=>choose('gemini'));
});
test('ChatGPT is called locked down, without your secrets, and its tokens are counted',async()=>{
 assert.equal((await claudeChat('hi',[],'2026-12-11')).reply,'hello from codex');
 const call=JSON.parse(readFileSync(log,'utf8'));
 for(const flag of ['read-only','features.shell_tool=false','web_search="disabled"','approval_policy="never"','--ephemeral','--ignore-user-config'])assert.ok(call.args.includes(flag),flag);
 assert.ok(!call.env.includes('GROWW_TOTP_SECRET')&&!call.env.includes('AUTH_SECRET'));
 assert.match(call.cwd,/tt-codex-/);
 assert.match(call.input,/INPUT:\n/);
 assert.equal((await usage()).total.input,50);
});
test('a failed Codex run is not mistaken for an answer',()=>{
 assert.equal(readCodex('{"type":"turn.failed"}'),null);
 assert.equal(readCodex('not json'),null);
});
