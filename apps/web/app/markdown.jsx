'use client';
import {Fragment,useState} from 'react';
import Icon from './icons';
export function Copy({text,label='Copy'}){
 const [done,setDone]=useState(false);
 return <button type="button" className="mini" onClick={async()=>{try{await navigator.clipboard.writeText(text);setDone(true);setTimeout(()=>setDone(false),1500);}catch{}}}><Icon name={done?'check':'copy'} size={13}/>{done?'Copied':label}</button>;
}
// Only http(s) links become clickable.
const inline=s=>s.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/).map((p,i)=>/^\[[^\]]+\]\(https?:/.test(p)?<a key={i} href={p.slice(p.indexOf('](')+2,-1)} target="_blank" rel="noreferrer noopener">{p.slice(1,p.indexOf(']('))}</a>:p.startsWith('`')?<code key={i}>{p.slice(1,-1)}</code>:p.startsWith('**')?<b key={i}>{p.slice(2,-2)}</b>:<Fragment key={i}>{p}</Fragment>);
// Just enough Markdown for chat replies, built as React elements so nothing is injected as HTML.
export default function Markdown({text}){
 return <div className="prose">{text.split(/```\w*\n?/).map((chunk,i)=>i%2?<pre key={i}><Copy text={chunk}/><code>{chunk}</code></pre>:chunk.split(/\n{2,}/).filter(b=>b.trim()).map((block,j)=>{
  const lines=block.trim().split('\n'),key=i+'-'+j;
  if(lines.every(l=>/^\s*(?:[-*•]|\d+\.)\s+/.test(l))){const List=/^\s*\d/.test(lines[0])?'ol':'ul';return <List key={key}>{lines.map((l,k)=><li key={k}>{inline(l.replace(/^\s*(?:[-*•]|\d+\.)\s+/,''))}</li>)}</List>;}
  return <p key={key}>{lines.map((l,k)=><Fragment key={k}>{k>0&&<br/>}{inline(l.replace(/^#+\s*/,''))}</Fragment>)}</p>;
 }))}</div>;
}
