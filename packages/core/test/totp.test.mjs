import test from 'node:test';
import assert from 'node:assert/strict';
import {totp,inSession,noVolume} from '../src/groww.mjs';

// RFC 6238 SHA-1 test secret, last six digits of the published codes.
const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
test('TOTP matches RFC 6238 vectors',()=>{
 assert.equal(totp(secret,59000),'287082');
 assert.equal(totp(secret,1111111109000),'081804');
 assert.equal(totp(secret,2000000000000),'279037');
});
test('TOTP rejects a non-base32 secret',()=>{
 assert.throws(()=>totp('not base32!'),/base32/);
});
test('pre-open candles and candles missing a price are dropped',()=>{
 assert.equal(inSession(['2026-10-05T09:00:00',null,null,null,null,319942,null]),false);
 assert.equal(inSession(['2026-10-05T09:05:00',null,1171.2,1171.2,1171.2,32639,null]),false);
 assert.equal(inSession(['2026-11-08T14:10:00',null,1322.1,1322.1,1322.1,44528,null]),false);
 assert.equal(inSession(['2026-10-05T00:00:00',100,101,99,100,10,null]),true);
});
test('null volume becomes zero',()=>{
 assert.deepEqual(noVolume(['2026-10-07T15:20:00',1207,1207,1207,1207,null,null]),['2026-10-07T15:20:00',1207,1207,1207,1207,0,null]);
});
