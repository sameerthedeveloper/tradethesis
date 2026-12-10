'use client';
import {useState} from 'react';
export default function LoginForm(){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(e){
  e.preventDefault();setBusy(true);setError('');
  try{
   const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
   const d=await r.json();
   if(!r.ok)throw Error(d.error);
   location.assign('/app');
  }catch(err){setError(err.message||'Could not sign in.');setBusy(false);}
 }
 return <form onSubmit={submit}>
  <label>Email<input type="email" name="email" autoComplete="username" required autoFocus value={email} onChange={e=>setEmail(e.target.value)}/></label>
  <label>Password<span className="secret"><input type={show?'text':'password'} name="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" onClick={()=>setShow(!show)} aria-pressed={show}>{show?'Hide':'Show'}</button></span></label>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <button className="btn" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
 </form>;
}
