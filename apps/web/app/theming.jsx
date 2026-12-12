'use client';
// Light, dark, or whatever the computer is set to. The choice is kept in this browser.
import {useSyncExternalStore} from 'react';
import Icon from './icons';
const KEY='algo-theme',EVENT='algo-theme';
const media=()=>window.matchMedia('(prefers-color-scheme: dark)');
const chosen=()=>document.documentElement.dataset.theme??'system';
const isDark=()=>chosen()==='dark'||(chosen()==='system'&&media().matches);
function apply(theme){
 if(theme==='system')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=theme;
 window.dispatchEvent(new Event(EVENT));
}
export function setTheme(theme){
 try{if(theme==='system')localStorage.removeItem(KEY);else localStorage.setItem(KEY,theme);}catch{}
 apply(theme);
}
function subscribe(change){
 const m=media(),other=e=>e.key===KEY&&apply(e.newValue??'system');
 m.addEventListener('change',change);window.addEventListener(EVENT,change);window.addEventListener('storage',other);
 return()=>{m.removeEventListener('change',change);window.removeEventListener(EVENT,change);window.removeEventListener('storage',other);};
}
export const useDark=()=>useSyncExternalStore(subscribe,isDark,()=>false);
export const useTheme=()=>useSyncExternalStore(subscribe,chosen,()=>'system');
export function ThemeToggle({className='icon-button'}){
 const dark=useDark(),label=dark?'Switch to light':'Switch to dark';
 return <button type="button" className={className} onClick={()=>setTheme(dark?'light':'dark')} aria-label={label} data-tip={label}><Icon name={dark?'sun':'moon'}/></button>;
}
