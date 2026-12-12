'use client';
// Second brain: your own notes, set like a reference book. Shelves on the left, one page open, what links to it below.
import {Fragment,useEffect,useRef,useState} from 'react';
import Icon from './icons';
import './brain.css';

const get=async url=>{const r=await fetch(url),d=await r.json();if(!r.ok)throw Error(d.error);return d;};
const slugOf=name=>name.trim().toLowerCase().replace(/\s+/g,'-');

// Notes are Markdown with [[wiki links]]. Built as React elements, so nothing in a note is run as HTML.
const token=/(`[^`]+`|\[\[[^\]]+\]\]|\*\*(?:[^*]|\*(?!\*))+\*\*|\[[^\]]+\]\([^\s)]+\)|(?<![\w*])\*[^*\s](?:[^*]*[^*\s])?\*(?![\w*]))/;
function inline(text,link){
 return text.split(token).map((p,i)=>{
  if(i%2===0)return p;
  if(p[0]==='`')return <code key={i}>{p.slice(1,-1)}</code>;
  if(p.startsWith('[[')){const [name,label]=p.slice(2,-2).split(/\\?\|/);return <Fragment key={i}>{link(slugOf(name.split('#')[0]),label??name.replace(/-/g,' '))}</Fragment>;}
  if(p.startsWith('**'))return <b key={i}>{inline(p.slice(2,-2),link)}</b>;
  if(p[0]==='*')return <em key={i}>{inline(p.slice(1,-1),link)}</em>;
  const [,label,href]=p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
  return /^https?:/.test(href)?<a key={i} href={href} target="_blank" rel="noreferrer noopener">{label}</a>:label;
 });
}
const bullet=/^(\s*)(?:[-*]|\d+\.)\s+(.*)$/;
const cells=line=>line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|(?![^[\]]*\]\])/).map(c=>c.trim());
function blocks(text,link){
 const lines=text.split('\n'),out=[];
 const starts=l=>/^(#{1,6}\s|```|\||>|---+\s*$)/.test(l)||bullet.test(l);
 for(let i=0;i<lines.length;){
  const line=lines[i],key=i;
  if(!line.trim()){i++;continue;}
  if(line.startsWith('```')){
   const code=[];for(i++;i<lines.length&&!lines[i].startsWith('```');i++)code.push(lines[i]);i++;
   out.push(<pre key={key}><code>{code.join('\n')}</code></pre>);
  }else if(/^#{1,6}\s/.test(line)){
   const Tag=line.startsWith('###')?'h3':'h2';out.push(<Tag key={key}>{inline(line.replace(/^#+\s+/,''),link)}</Tag>);i++;
  }else if(/^---+\s*$/.test(line)){out.push(<hr key={key}/>);i++;}
  else if(line.startsWith('|')){
   const rows=[];for(;lines[i]?.startsWith('|');i++)if(!/^\|[\s:|-]+$/.test(lines[i]))rows.push(cells(lines[i]));
   const [head,...body]=rows;
   out.push(<div className="note-table" key={key}><table><thead><tr>{head.map((c,k)=><th key={k}>{inline(c,link)}</th>)}</tr></thead><tbody>{body.map((r,j)=><tr key={j}>{r.map((c,k)=><td key={k}>{inline(c,link)}</td>)}</tr>)}</tbody></table></div>);
  }else if(line.startsWith('>')){
   const quote=[];for(;lines[i]?.startsWith('>');i++)quote.push(lines[i].replace(/^>\s?/,''));
   out.push(<blockquote key={key}>{blocks(quote.join('\n'),link)}</blockquote>);
  }else if(bullet.test(line)){
   const items=[],ordered=/^\s*\d/.test(line);
   for(;i<lines.length;i++){
    const m=lines[i].match(bullet);
    if(m)items.push({depth:Math.min(2,Math.floor(m[1].length/2)),text:m[2]});
    else if(/^\s{2,}\S/.test(lines[i]))items.at(-1).text+=' '+lines[i].trim();
    else break;
   }
   const List=ordered?'ol':'ul';
   out.push(<List key={key}>{items.map((x,k)=><li key={k} data-depth={x.depth}>{inline(x.text,link)}</li>)}</List>);
  }else{
   const para=[line];for(i++;i<lines.length&&lines[i].trim()&&!starts(lines[i]);i++)para.push(lines[i]);
   out.push(<p key={key}>{inline(para.join(' '),link)}</p>);
  }
 }
 return out;
}

export function Note({slug,onOpen,onAsk}){
 const [note,setNote]=useState(null),[error,setError]=useState(''),top=useRef(null);
 useEffect(()=>{
  let current=true;setError('');
  get('/api/brain?page='+encodeURIComponent(slug)).then(n=>{if(current){setNote(n);top.current?.scrollTo(0,0);}}).catch(e=>current&&setError(e.message));
  return()=>{current=false;};
 },[slug]);
 const link=(to,label)=>note.exists.includes(to)?<button type="button" className="wikilink" onClick={()=>onOpen(to)}>{label}</button>:<span className="unwritten" title="Not written yet">{label}</span>;
 return <article className="note" ref={top}>
  <button type="button" className="note-back" onClick={()=>onOpen(null)}>← All notes</button>
  {error?<p className="muted">{error}</p>:!note||note.slug!==slug?<p className="muted">Opening…</p>:<div className="note-sheet" key={slug}>
   <header>
    <p className="eyebrow">{note.type}{note.updated?' · updated '+note.updated:''}</p>
    <h1>{note.title}</h1>
    {note.summary&&<p className="note-lede">{note.summary.replace(/[*`]/g,'')}</p>}
    {onAsk&&<button type="button" className="note-ask" onClick={()=>onAsk(note.title)}><Icon name="sparkle" size={15}/>Ask about this</button>}
   </header>
   <div className="note-body">{blocks(note.body,link)}</div>
   {note.linkedFrom.length>0&&<footer><h2>Linked from</h2><div>{note.linkedFrom.map(p=><button type="button" key={p.slug} onClick={()=>onOpen(p.slug)}>{p.title}</button>)}</div></footer>}
  </div>}
 </article>;
}

export default function Brain({slug,onOpen,onAsk}){
 const [index,setIndex]=useState(null),[query,setQuery]=useState(''),[results,setResults]=useState(null),[error,setError]=useState('');
 useEffect(()=>{get('/api/brain').then(setIndex).catch(e=>setError(e.message));},[]);
 useEffect(()=>{
  if(!query.trim())return setResults(null);
  let current=true;const t=setTimeout(()=>get('/api/brain?q='+encodeURIComponent(query)).then(d=>current&&setResults(d.results)).catch(()=>{}),180);
  return()=>{current=false;clearTimeout(t);};
 },[query]);
 if(error)return <div className="brain-empty"><h1>Second brain</h1><p>{error}</p></div>;
 if(!index)return <div className="brain-empty"><p>Opening your notes…</p></div>;
 if(index.missing)return <div className="brain-empty"><h1>No notes yet</h1><p>Put your vault in a folder named <code>second brain</code> next to the app, with your pages inside <code>wiki/</code>. Or set <code>SECOND_BRAIN_DIR</code> in <code>.env.local</code> and restart.</p></div>;
 const row=p=><li key={p.slug}><button type="button" aria-current={p.slug===slug?'page':undefined} onClick={()=>onOpen(p.slug)}>{p.title}</button></li>;
 return <div className={'brain '+(slug?'reading':'')}>
  <nav className="shelves" aria-label="Notes">
   <input type="search" placeholder={`Search ${index.total} notes`} aria-label="Search notes" value={query} onChange={e=>setQuery(e.target.value)}/>
   {results?(results.length?<ul>{results.map(row)}</ul>:<p className="muted">No note mentions that.</p>)
    :index.shelves.map(s=><section key={s.name}><h2>{s.name}<span>{s.pages.length}</span></h2><ul>{s.pages.map(row)}</ul></section>)}
  </nav>
  {slug?<Note slug={slug} onOpen={onOpen} onAsk={onAsk}/>:<div className="contents">
   <header><p className="eyebrow">{index.total} notes · {index.shelves.length} shelves</p><h1>What you <em>already know.</em></h1></header>
   <div className="contents-grid">{index.shelves.map((s,i)=><section key={s.name} style={{'--i':Math.min(i,12)}}><span>{String(i+1).padStart(2,'0')}</span><h2>{s.name}</h2><ul>{s.pages.map(row)}</ul></section>)}</div>
  </div>}
 </div>;
}
