// JWT sign-in for one owner account, set with environment variables. No database, no public sign-up:
// whoever signs in uses the owner's data keys, so only the owner may.
import {createHmac,createHash,timingSafeEqual,randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
export const cookieName='tt_session';
export const lifetime=7*24*3600;
const issuer='tradethesis',audience='tradethesis-web';
const env=k=>process.env[k]?.trim()||'';
const owner=()=>env('AUTH_EMAIL').toLowerCase();
export const authEnabled=()=>!!owner()&&env('AUTH_PASSWORD').length>=10&&env('AUTH_SECRET').length>=32;
const anySet=()=>!!(env('AUTH_EMAIL')||env('AUTH_PASSWORD')||env('AUTH_SECRET'));
const localHost=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
// Without a login, only your own computer gets in. A half-finished setup stays locked.
export const openLocally=host=>!anySet()&&!process.env.VERCEL&&localHost.test(host||'');

const same=(a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
export function checkLogin(email,password){
 if(!authEnabled())return false;
 const a=same(String(email).trim().toLowerCase(),owner()),b=same(String(password),env('AUTH_PASSWORD'));
 return a&&b;
}
// The password is part of the signing key, so changing it signs every device out.
const key=()=>createHmac('sha256',env('AUTH_SECRET')).update(env('AUTH_PASSWORD')).digest('hex');
export function createToken(now=Date.now()){
 return jwt.sign({iat:Math.floor(now/1000)},key(),{algorithm:'HS256',expiresIn:lifetime,issuer,audience,subject:owner(),jwtid:randomUUID()});
}
// Returns the signed-in email, or null for anything forged, expired or meant for something else.
export function verifyToken(token,now=Date.now()){
 if(!authEnabled()||typeof token!=='string')return null;
 try{
  const claims=jwt.verify(token,key(),{algorithms:['HS256'],issuer,audience,subject:owner(),clockTimestamp:Math.floor(now/1000)});
  return claims.exp?claims.sub:null;
 }catch{return null;}
}
export function sessionUser(req){
 const bearer=req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
 if(bearer)return verifyToken(bearer);
 const cookie=(req.headers.get('cookie')||'').match(new RegExp('(?:^|;\\s*)'+cookieName+'=([^;]+)'))?.[1];
 return cookie?verifyToken(cookie):null;
}
export const signedIn=req=>!!sessionUser(req)||openLocally(req.headers.get('host'));
