'use client';
// The second brain everywhere else: chips beside whatever you are looking at, opening the note in a side sheet
// so you keep your place.
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {topicsFor} from '@tradethesis/core/topics.mjs';
import {Note} from './brain';
import Icon from './icons';

const Context=createContext(null);
export function NotesProvider({onAsk,onShelve,children}){
 const [titles,setTitles]=useState(null),[open,setOpen]=useState(null),sheet=useRef(null);
 useEffect(()=>{fetch('/api/brain').then(r=>r.ok?r.json():null).then(d=>d?.shelves&&setTitles(new Map(d.shelves.flatMap(s=>s.pages.map(p=>[p.slug,p.title]))))).catch(()=>{});},[]);
 useEffect(()=>{const d=sheet.current;if(open&&!d.open)d.showModal();if(!open&&d?.open)d.close();},[open]);
 const close=()=>setOpen(null);
 return <Context.Provider value={{titles,open:setOpen}}>
  {children}
  <dialog className="note-peek" ref={sheet} aria-label="Note" onClose={close} onClick={e=>e.target===e.currentTarget&&close()}>
   {open&&<>
    <div className="peek-bar"><span>Second brain</span><button type="button" onClick={()=>{onShelve(open);close();}}>Open full page</button><button type="button" aria-label="Close note" onClick={close}><Icon name="close" size={14}/></button></div>
    <Note slug={open} onOpen={slug=>slug?setOpen(slug):close()} onAsk={onAsk?title=>{close();onAsk(title);}:null}/>
   </>}
  </dialog>
 </Context.Provider>;
}

// `about` is any text on screen; `slugs` names notes directly. Shows nothing if you have no note on it.
export default function Notes({about='',slugs=[],max=3,label='From your notes'}){
 const notes=useContext(Context);
 if(!notes?.titles)return null;
 const found=[...new Set([...slugs,...topicsFor(about,8)])].filter(s=>notes.titles.has(s)).slice(0,max);
 if(!found.length)return null;
 return <div className="note-chips"><span>{label}</span>{found.map(s=><button type="button" key={s} onClick={()=>notes.open(s)}><Icon name="brain" size={13}/>{notes.titles.get(s)}</button>)}</div>;
}
