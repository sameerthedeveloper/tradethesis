'use client';
import {useEffect,useRef,useState} from 'react';
import {forms,defaults} from '@tradethesis/core/params.mjs';
import Icon from './icons';
import {getPrefs} from '@tradethesis/core/prefs.mjs';
const quick={capital:[10000,25000,50000,100000],quantity:[1,10,50,100]};
const choices={side:['above','below'],period:['1 month','3 months','6 months','1 year']};

// Asks for the details a prompt needs, then hands back the finished command.
export default function ParamPrompt({ask,onRun,onClose,busy}){
 const form=forms[ask.name],box=useRef(null);
 const [values,setValues]=useState(()=>{
  const p=getPrefs(),given=Object.fromEntries(Object.entries(ask.values??{}).filter(([,v])=>v));
  return {...defaults,capital:String(p.capital),symbol:p.symbol,symbols:p.symbol,price:'',...given};
 });
 const set=(k,v)=>setValues(a=>({...a,[k]:v}));
 // Start in the first empty box.
 useEffect(()=>{const inputs=[...box.current.querySelectorAll('input:not([type=date]),select')];(inputs.find(i=>!i.value)??inputs[0])?.focus();},[]);
 const ready=form.fields.every(([k])=>k==='date'||String(values[k]).trim());
 const clean={...values,symbol:String(values.symbol).trim().toUpperCase(),symbols:String(values.symbols).trim().toUpperCase()};
 const command=ready?form.make(clean):'';
 const field=([k,label])=>{
  if(choices[k])return <fieldset key={k}><legend>{label}</legend><div className="chips">{choices[k].map(c=><button type="button" key={c} aria-pressed={values[k]===c} onClick={()=>set(k,c)}>{c}</button>)}</div></fieldset>;
  const numeric=['capital','price','quantity'].includes(k);
  // Typed words like "yesterday" stay as text; a date picker only understands YYYY-MM-DD.
  const picker=k==='date'&&(!values.date||/^\d{4}-\d{2}-\d{2}$/.test(values.date));
  return <fieldset key={k} className={k==='symbols'?'wide':''}><legend>{label}</legend>
   <input aria-label={label} type={picker?'date':numeric?'number':'text'} min={numeric?0:undefined} step={k==='price'?'0.05':numeric?1:undefined} value={values[k]} placeholder={k==='symbol'?'RELIANCE':k==='symbols'?'SPAL, RELIANCE, TCS':k==='price'?'0.00':''} onChange={e=>set(k,k.startsWith('symbol')?e.target.value.toUpperCase():e.target.value)}/>
   {quick[k]&&<div className="chips">{quick[k].map(n=><button type="button" key={n} aria-pressed={String(values[k])===String(n)} onClick={()=>set(k,String(n))}>{k==='capital'?'₹'+n.toLocaleString('en-IN'):n}</button>)}</div>}
  </fieldset>;
 };
 return <form ref={box} className="params" aria-label={form.title} onSubmit={e=>{e.preventDefault();if(ready&&!busy)onRun(command);}} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}}}>
  <header><Icon name={ask.name==='backtest'?'grid':ask.name} size={18}/><b>{form.title}</b><span>Fill in, then press Enter</span><button type="button" onClick={onClose} aria-label="Close"><Icon name="close" size={13}/></button></header>
  <div className="params-fields">{form.fields.map(field)}</div>
  <footer><code>{command||'Fill the empty boxes'}</code>{form.list&&<button type="button" className="plain" disabled={busy} onClick={()=>onRun(form.list[0])}>{form.list[1]}</button>}<button className="go" disabled={!ready||busy}>Run<Icon name="send" size={13}/></button></footer>
 </form>;
}
