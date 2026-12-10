// Which AI on this computer answers: Claude Code, or ChatGPT through OpenAI's Codex CLI.
// Both use the person's own sign-in; this app never sees or stores their account.
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,delimiter} from 'node:path';
import {dataDir} from './datadir.mjs';
export const names={claude:'Claude Code',codex:'ChatGPT'};
const choices=['auto','claude','codex','off'];
function find(command,override){
 if(override)return existsSync(override)?override:null;
 // Apps opened from the menu bar get a short PATH, so the usual install folders are checked too.
 const folders=[join(homedir(),'.local/bin'),'/opt/homebrew/bin','/usr/local/bin',...(process.env.PATH||'').split(delimiter)];
 return folders.filter(Boolean).map(f=>join(f,command)).find(existsSync)??null;
}
export const binaries=()=>({claude:find('claude',process.env.CLAUDE_BIN),codex:find('codex',process.env.CODEX_BIN)});
export function chosen(){
 try{const c=JSON.parse(readFileSync(join(dataDir(),'ai.json'),'utf8')).provider;if(choices.includes(c))return c;}catch{}
 return 'auto';
}
export function choose(provider){
 if(!choices.includes(provider))throw Error('Unknown AI choice.');
 mkdirSync(dataDir(),{recursive:true});
 writeFileSync(join(dataDir(),'ai.json'),JSON.stringify({provider}));
}
// 'claude', 'codex' or null. Automatic prefers Claude Code.
export function provider(){
 const want=chosen(),have=binaries();
 if(want==='off')return null;
 if(want!=='auto')return have[want]?want:null;
 return have.claude?'claude':have.codex?'codex':null;
}
export const aiName=()=>names[provider()]??'AI';
export const aiStatus=()=>{const have=binaries();return {chosen:chosen(),active:provider(),found:{claude:!!have.claude,codex:!!have.codex}};};

// Codex is an agent, so it gets as little as possible: no shell, nothing writable, no saved session.
export function codexArgs({search=false,light=false}={}){
 return ['exec','--json','--skip-git-repo-check','--ephemeral','--ignore-user-config','--ignore-rules','--sandbox','read-only',
  '-c','approval_policy="never"','-c','features.shell_tool=false','-c',`web_search="${search?'live':'disabled'}"`,
  ...(light?['-c','model_reasoning_effort="low"']:[]),'-'];
}
// Reads Codex's line-by-line JSON: the last message is the answer.
export function readCodex(stdout){
 let text=null,usage={};
 for(const line of stdout.split('\n')){
  let e;try{e=JSON.parse(line);}catch{continue;}
  if(e.type==='turn.failed'||e.type==='error')return null;
  if(e.type==='item.completed'&&e.item?.type==='agent_message')text=e.item.text;
  if(e.type==='turn.completed')usage=e.usage??{};
 }
 return typeof text==='string'?{text,input:usage.input_tokens??0,output:usage.output_tokens??0,cost:0}:null;
}
