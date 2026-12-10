import {signedIn} from '@tradethesis/auth';
// Blocks other websites from calling the app with your cookie.
export function sameOrigin(req){
 const host=req.headers.get('host')||'',origin=req.headers.get('origin');
 return req.headers.get('sec-fetch-site')!=='cross-site'&&(!origin||origin==='http://'+host||origin==='https://'+host);
}
// Every API route asks this: from this app, and either signed in or on your own computer.
export const allowed=req=>sameOrigin(req)&&signedIn(req);
export const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function input(req,limit=8192){
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw Error('Expected JSON.');
 let length=0;const chunks=[];
 for await(const chunk of req.body??[]){length+=chunk.length;if(length>limit)throw Error('Message too large.');chunks.push(chunk);}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
