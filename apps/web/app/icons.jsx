'use client';
// One icon family (Phosphor) for the whole app. Duotone for places, bold for actions.
import {SidebarSimple,Gauge,FilePdf,DownloadSimple,ArrowArcLeft,ArrowsOut,Camera,Cursor,LineSegment,Minus,Rectangle,Rows,Ruler,Bell,Newspaper,Presentation,Users,Bank,ArrowClockwise,ArrowUp,ArrowUpRight,Binoculars,BookmarkSimple,Books,Calculator,ChartLineUp,Check,CheckCircle,ClockCounterClockwise,Code,Copy,DiceFive,List,NotePencil,Pause,PencilSimple,Play,Plus,ShieldCheck,SignIn,SignOut,SlidersHorizontal,Sparkle,SquaresFour,Stop,Ticket,Trash,TrendUp,Wallet,X,XCircle} from '@phosphor-icons/react';
const icons={rail:SidebarSimple,dashboard:Gauge,mark:TrendUp,plus:Plus,newChat:NotePencil,grid:SquaresFour,wallet:Wallet,play:Play,pause:Pause,send:ArrowUp,stop:Stop,bookmark:BookmarkSimple,settings:SlidersHorizontal,chart:ChartLineUp,clock:ClockCounterClockwise,close:X,book:Books,code:Code,menu:List,edit:PencilSimple,trash:Trash,copy:Copy,check:Check,retry:ArrowClockwise,external:ArrowUpRight,sparkle:Sparkle,pass:CheckCircle,fail:XCircle,trade:Ticket,scan:Binoculars,entry:SignIn,exit:SignOut,size:Calculator,risk:ShieldCheck,odds:DiceFive,news:Newspaper,analyst:Presentation,insiders:Users,alerts:Bell,broker:Bank,report:FilePdf,download:DownloadSimple,camera:Camera,expand:ArrowsOut,undo:ArrowArcLeft,'draw-cursor':Cursor,'draw-hline':Minus,'draw-trend':LineSegment,'draw-ray':ArrowUpRight,'draw-rect':Rectangle,'draw-fib':Rows,'draw-measure':Ruler};
const duotone=new Set(['dashboard','book','code','grid','wallet','chart','clock','bookmark','newChat','trade','scan','entry','exit','size','risk','odds','sparkle','report','news','analyst','insiders','alerts','broker']);
const filled=new Set(['play','pause','stop','pass','fail']);
export default function Icon({name,size=19,weight}){
 const Glyph=icons[name];
 return <Glyph size={size} weight={weight??(filled.has(name)?'fill':duotone.has(name)?'duotone':'bold')} aria-hidden="true"/>;
}
