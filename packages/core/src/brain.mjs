// The second brain: a folder of linked Markdown notes (an Obsidian "LLM wiki"), read and never written.
// Only wiki/ is opened. raw/ holds the books and files the notes were made from.
import {readdir,readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';

const dirs=()=>process.env.SECOND_BRAIN_DIR?[process.env.SECOND_BRAIN_DIR]:[join(process.cwd(),'second brain'),join(process.cwd(),'..','..','second brain')];
export const slugOf=name=>name.trim().toLowerCase().replace(/\.md$/,'').replace(/\s+/g,'-');
const plain=s=>s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g,'$2').replace(/\[\[([^\]]+)\]\]/g,'$1').replace(/[*`]/g,'');
const linksIn=s=>[...new Set([...s.matchAll(/\[\[([^\]|#]+)/g)].map(m=>slugOf(m[1])))];

async function markdownIn(dir){
 const entries=await readdir(dir,{withFileTypes:true});
 const found=await Promise.all(entries.map(e=>e.isDirectory()?markdownIn(join(dir,e.name)):e.name.endsWith('.md')?[join(dir,e.name)]:[]));
 return found.flat();
}
function page(file,text){
 const front=text.match(/^---\n([\s\S]*?)\n---\n?/),body=front?text.slice(front[0].length):text;
 const meta=Object.fromEntries((front?.[1]??'').split('\n').map(l=>l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map(m=>[m[1],m[2]]));
 const slug=slugOf(file.split('/').pop());
 const title=plain(meta.name||body.match(/^#\s+(.+)$/m)?.[1]||slug.replace(/-/g,' '));
 return {slug,title,type:meta.type??'note',updated:meta.last_updated??meta.date??null,body:body.replace(/^\s*#\s+.+\n/,'').trim(),links:linksIn(body)};
}
// index.md is the catalogue: bold lines and ## headings name groups, bullets list pages with a summary.
function catalogue(text){
 const groups=[],summaries={};
 let section='',group=null;
 const lines=text.replace(/\n {2,}(?![-*] )/g,' ').split('\n');
 for(const line of lines){
  const heading=line.match(/^##\s+(.+)$/),bold=line.match(/^\*\*(.+?)\*\*/),item=line.match(/^-\s+\[\[([^\]|]+)[^\]]*\]\]\s*(?:—\s*(.*))?$/);
  if(heading){section=heading[1].trim();group=null;}
  else if(bold){group={name:plain(bold[1]),slugs:[]};groups.push(group);}
  else if(item){
   const slug=slugOf(item[1]);
   if(!group||(group.section&&group.section!==section)){group={name:section,slugs:[]};groups.push(group);}
   group.section=section;group.slugs.push(slug);summaries[slug]=plain(item[2]??'');
  }
 }
 return {groups,summaries};
}

let cache=null;
export async function brain(){
 for(const dir of dirs()){
  let files;
  try{files=await markdownIn(join(dir,'wiki'));}catch{continue;}
  const journal=join(dir,'Trading Journal.md');
  if(await stat(journal).catch(()=>null))files.push(journal);
  // Re-read only when a note changed, so edits made in Obsidian show up on the next visit.
  const stamp=dir+(await Promise.all(files.map(async f=>f+(await stat(f)).mtimeMs))).join();
  if(cache?.stamp===stamp)return cache.data;
  const all=await Promise.all(files.map(async f=>page(f,await readFile(f,'utf8'))));
  const pages=new Map(all.map(p=>[p.slug,p]));
  const {groups,summaries}=catalogue(pages.get('index')?.body??'');
  pages.delete('index');
  for(const p of pages.values())p.summary=summaries[p.slug]??'';
  const listed=new Set();
  const shelves=groups.map(g=>({name:g.name,slugs:g.slugs.filter(s=>pages.has(s)&&!listed.has(s)&&listed.add(s))})).filter(g=>g.slugs.length);
  const rest=[...pages.keys()].filter(s=>!listed.has(s)).sort();
  if(rest.length)shelves.push({name:'Other notes',slugs:rest});
  cache={stamp,data:{pages,groups:shelves}};
  return cache.data;
 }
 return null;
}

const ignore=new Set('a an and are as at be but by can do does explain for from give how i in is it its me my notes of on or please should show tell that the their this to use using was what when where which why will with you your about stock stocks trade trading market price much many per any some there hello'.split(' '));
const words=s=>(s.toLowerCase().match(/[a-z0-9]+/g)??[]).filter(w=>w.length>1&&!ignore.has(w)).map(w=>w.length>3?w.replace(/s$/,''):w);
// A word in the title counts most, then in the one-line summary, then in the text.
export function search(data,query,limit=20){
 const terms=[...new Set(words(query))];
 if(!terms.length)return [];
 return [...data.pages.values()].map(p=>{
  const title=new Set(words(p.title+' '+p.slug)),summary=new Set(words(p.summary)),body=p.body.toLowerCase();
  let score=0,named=0;
  for(const t of terms){
   if(title.has(t)){score+=10;named++;}
   if(summary.has(t)){score+=4;named++;}
   score+=Math.min(3,body.split(t).length-1);
  }
  // Longer titles that match only partly rank below exact ones.
  if(score&&named)score+=5*[...title].filter(w=>terms.includes(w)).length/title.size;
  return {page:p,score,named};
 }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,limit);
}
// The notes worth sending to the AI with a question. Nothing is sent unless a title or summary matches well.
export async function notesFor(question,size=1800){
 const data=await brain();
 if(!data)return [];
 return search(data,question,8).filter(r=>r.named&&r.score>=10&&r.page.type==='concept').slice(0,2)
  .map(({page})=>({slug:page.slug,title:page.title,text:page.body.slice(0,size)}));
}
// Named notes, trimmed, for the AI desks that already know their subject.
export async function pages(slugs,size=1200){
 const data=await brain();
 return slugs.flatMap(s=>{const p=data?.pages.get(s);return p?[{slug:s,title:p.title,text:p.body.slice(0,size)}]:[];});
}
// Turns [[slug]] citations in a reply into plain titles, and lists the notes that were cited.
export function cited(reply,notes){
 const used=new Set();
 const find=name=>{const n=notes.find(n=>n.slug===slugOf(name));if(n)used.add(n);return n;};
 const text=reply
  // A citation tacked on after a sentence is dropped: the note is listed under the reply anyway.
  .replace(/(?<=[.!?])(?:[ \t]*[([]?\[\[[^\]]+\]\][)\]]?[,;]?)+[.]?(?=[ \t]*(?:\n|$))/g,all=>{for(const m of all.matchAll(/\[\[([^\]|]+)/g))find(m[1]);return '';})
  .replace(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g,(_,name)=>find(name)?.title??name);
 return {text,sources:[...used].map(({slug,title})=>({slug,title}))};
}
