import test from 'node:test';
import assert from 'node:assert/strict';
import {createToken,cookieName} from '@tradethesis/auth';
import {allowed} from '../lib/http.mjs';
const req=headers=>new Request('https://x.example/api/chat',{headers});
test('API calls need a token and must come from this site',()=>{
 Object.assign(process.env,{AUTH_EMAIL:'me@example.com',AUTH_PASSWORD:'a-long-password',AUTH_SECRET:'s'.repeat(32)});
 const cookie=cookieName+'='+createToken();
 assert.ok(allowed(req({host:'x.example',cookie})));
 assert.ok(allowed(req({host:'x.example',authorization:'Bearer '+createToken()})));
 assert.ok(!allowed(req({host:'x.example'})));
 assert.ok(!allowed(req({host:'localhost:3000'})));
 assert.ok(!allowed(req({host:'x.example',cookie,origin:'https://evil.example'})));
 for(const k of ['AUTH_EMAIL','AUTH_PASSWORD','AUTH_SECRET'])delete process.env[k];
});
