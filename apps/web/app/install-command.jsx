'use client';
import {useState} from 'react';
export const command='curl -fsSL https://raw.githubusercontent.com/sameerthedeveloper/tradethesis/main/install.sh | bash';
export default function InstallCommand(){
 const [state,setState]=useState('Copy');
 async function copy(){
  try{await navigator.clipboard.writeText(command);setState('Copied');}catch{setState('Select it');}
  setTimeout(()=>setState('Copy'),2000);
 }
 return <div className="install">
  <span aria-hidden="true">$</span>
  <code>{command}</code>
  <button type="button" onClick={copy}>{state}</button>
 </div>;
}
