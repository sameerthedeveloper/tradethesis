// The night edition of a light colour: warm black paper, bone ink, brighter green and red.
// The stylesheets carry both as light-dark(); charts draw on a canvas, so they ask here.
const greys=[[0,'f5f4ec'],[.06,'ecebe3'],[.15,'d8d7ce'],[.3,'bcbbb1'],[.42,'9e9d94'],[.55,'828279'],[.72,'55564f'],[.83,'3c3d37'],[.9,'2e2f2a'],[.93,'272824'],[.965,'1d1e1b'],[1,'141512']];
const hex2=n=>Math.round(n).toString(16).padStart(2,'0');
const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));

function grey(l){
 const i=Math.max(1,greys.findIndex(([at])=>at>=l)),[a,from]=greys[i-1],[b,to]=greys[i];
 const end=rgb(to);
 return rgb(from).map((v,k)=>hex2(v+(end[k]-v)*(l-a)/(b-a))).join('');
}
function colour([r,g,b],l){
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
 const h=((max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
 const s=d/255/(1-Math.abs(2*l-1));
 // Pale tints become deep ones; strong colours are lifted so they read on black.
 const next=l>.8?.14+(1-l)*.5:Math.min(.7,Math.max(l,l+.26));
 const a=Math.min(s,.75)*Math.min(next,1-next);
 return [0,8,4].map(n=>{const k=(n+h/30)%12;return hex2(255*(next-a*Math.max(-1,Math.min(k-3,9-k,1))));}).join('');
}
export function parse(value){
 let h=value==='white'?'ffffff':value==='black'?'000000':value.replace('#','');
 if(h.length<5)h=[...h].map(c=>c+c).join('');
 const c=rgb(h),l=(Math.max(...c)+Math.min(...c))/510;
 return {c,l,alpha:h.slice(6)};
}
export function tone(value){
 if(!/^(#[0-9a-f]{3,8}|white|black)$/i.test(value))return value;
 const {c,l,alpha}=parse(value);
 return '#'+(Math.max(...c)-Math.min(...c)<24?grey(l):colour(c,l))+alpha;
}
