import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {authEnabled,checkLogin,createToken,verifyToken,openLocally,sessionUser,cookieName,lifetime} from '../src/index.mjs';
const setup=()=>Object.assign(process.env,{AUTH_EMAIL:'me@example.com',AUTH_PASSWORD:'a-long-password',AUTH_SECRET:'s'.repeat(32)});
const clear=()=>{for(const k of ['AUTH_EMAIL','AUTH_PASSWORD','AUTH_SECRET','VERCEL'])delete process.env[k];};
const req=headers=>new Request('https://x.example/',{headers});

test('without a login only your own computer gets in, and never on Vercel',()=>{
 clear();
 assert.ok(openLocally('127.0.0.1:3000'));
 assert.ok(!openLocally('x.example'));
 process.env.VERCEL='1';assert.ok(!openLocally('localhost:3000'));
 clear();
 // Half set up means locked, not open.
 process.env.AUTH_PASSWORD='short';assert.ok(!openLocally('localhost:3000'));assert.ok(!authEnabled());
 clear();
});
test('a correct login gets a standard JWT that expires',()=>{
 setup();
 assert.ok(checkLogin('ME@example.com ','a-long-password'));
 assert.ok(!checkLogin('me@example.com','wrong'));
 assert.ok(!checkLogin('other@example.com','a-long-password'));
 const token=createToken(),{header,payload}=jwt.decode(token,{complete:true});
 assert.equal(header.alg,'HS256');
 assert.equal(payload.sub,'me@example.com');
 assert.equal(payload.exp-payload.iat,lifetime);
 assert.equal(verifyToken(token),'me@example.com');
 assert.equal(verifyToken(token,Date.now()+(lifetime+5)*1000),null);
 clear();
});
test('forged, unsigned and outdated tokens are refused',()=>{
 setup();
 const token=createToken(),[head,body,mark]=token.split('.');
 const claims={sub:'me@example.com',iss:'tradethesis',aud:'tradethesis-web',exp:9e9};
 assert.equal(verifyToken(jwt.sign(claims,'someone-elses-key')),null);
 assert.equal(verifyToken(jwt.sign(claims,null,{algorithm:'none'})),null);
 assert.equal(verifyToken(head+'.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.'+mark),null);
 assert.equal(verifyToken(head+'.'+body),null);
 process.env.AUTH_PASSWORD='a-new-password';
 assert.equal(verifyToken(token),null);
 clear();
});
test('the token is read from the cookie or a Bearer header',()=>{
 setup();
 const token=createToken();
 assert.equal(sessionUser(req({cookie:'a=1; '+cookieName+'='+token})),'me@example.com');
 assert.equal(sessionUser(req({authorization:'Bearer '+token})),'me@example.com');
 assert.equal(sessionUser(req({authorization:'Bearer nonsense'})),null);
 assert.equal(sessionUser(req({})),null);
 clear();
});
