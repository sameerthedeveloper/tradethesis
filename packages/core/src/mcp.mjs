import {randomBytes} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {UnauthorizedError} from '@modelcontextprotocol/sdk/client/auth.js';
const endpoint=new URL('https://mcp.groww.in/mcp');
const sessions=globalThis.__algoGrowwSessions??=new Map();
const opts={timeout:12000};
const readOnly=new Set(['get_stock_quote','get_market_quote','get_quote','get_ltp','get_stock_price','get_live_price','get_ohlc','get_market_data','get_historical_candles','get_historical_data','get_stock_fundamentals','get_company_fundamentals']);
export const isReadTool=t=>readOnly.has(t.name)&&t.annotations?.destructiveHint!==true&&t.annotations?.readOnlyHint!==false;
export const nonce=()=>randomBytes(24).toString('hex');
const growwUrl=url=>{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||u.port||!(u.hostname==='groww.in'||u.hostname.endsWith('.groww.in')))throw Error('Not an approved Groww HTTPS origin.');return u;};
async function boundedFetch(input,init){
 const url=growwUrl(input instanceof Request?input.url:input);
 return fetch(url,{...init,redirect:'error',signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
}
export function session(id){const s=id&&sessions.get(id);if(!s)return null;if(s.until<Date.now()){sessions.delete(id);return null;}return s;}
export function forget(id){sessions.delete(id);}
function provider(s){
 return {redirectUrl:s.callback,clientMetadata:{client_name:'TradeThesis Local',redirect_uris:[s.callback],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'},state:()=>s.state,clientInformation:()=>s.client,saveClientInformation:i=>{s.client=i;},tokens:()=>s.token,saveTokens:t=>{s.token=t;},redirectToAuthorization:u=>{s.redirect=growwUrl(u).href;},saveCodeVerifier:v=>{s.verifier=v;},codeVerifier:()=>{if(!s.verifier)throw Error('Missing PKCE verifier');return s.verifier;},invalidateCredentials:scope=>{if(scope==='tokens'||scope==='all')s.token=null;if(scope==='verifier'||scope==='all')s.verifier=null;if(scope==='client'||scope==='all')s.client=null;}};
}
async function connected(s,operation,code){
 const transport=new StreamableHTTPClientTransport(endpoint,{authProvider:provider(s),fetch:boundedFetch});
 const client=new Client({name:'algo-trader-local',version:'3.0.0'},{capabilities:{}});
 try {if(code)await transport.finishAuth(code);await client.connect(transport,opts);return await operation(client);}
 finally{await transport.close().catch(()=>{});}
}
const list=async c=>(await c.listTools(undefined,opts)).tools.filter(isReadTool);
export async function start(callback){
 for(const id of sessions.keys())session(id);
 if(sessions.size>=20)throw Error('Too many pending connections. Try again in a few minutes.');
 const id=nonce(),s={callback,state:nonce(),until:Date.now()+5*60000,redirect:null};
 sessions.set(id,s);
 try{await connected(s,list);s.ready=true;s.until=Date.now()+90*60000;}catch(e){
  if(!(e instanceof UnauthorizedError)||!s.redirect){sessions.delete(id);throw Error('Could not start Groww MCP sign-in. Groww may not allow this local callback.');}
 }
 return {id,url:s.redirect,ready:!!s.ready};
}
export async function finish(s,state,code){
 if(s.ready||state!==s.state||typeof code!=='string'||!code||code.length>4096)throw Error('OAuth state did not match. Restart the connection.');
 s.state=null;s.tools=await connected(s,list,code);s.ready=true;s.verifier=null;s.until=Date.now()+90*60000;
}
export async function queryQuote(s,symbol,exchange){
 if(!s?.ready)throw Error('Connect Groww MCP first.');
 if(!/^[A-Z0-9&._-]{1,30}$/.test(symbol)||!['NSE','BSE'].includes(exchange))throw Error('Invalid symbol or exchange.');
 return connected(s,async c=>{
  const tools=(await list(c)).filter(t=>/quote|ltp|stock_price|live_price/.test(t.name));
  const supported={symbol,trading_symbol:symbol,stock_symbol:symbol,exchange,segment:'CASH',exchange_symbol:exchange+'_'+symbol};
  for(const t of tools){
   const props=t.inputSchema?.properties||{}, required=t.inputSchema?.required||[];
   if(!['symbol','trading_symbol','stock_symbol','exchange_symbol'].some(k=>props[k])||required.some(k=>!Object.hasOwn(supported,k)))continue;
   const args=Object.fromEntries(Object.entries(supported).filter(([k])=>Object.hasOwn(props,k)));
   const result=await c.callTool({name:t.name,arguments:args},undefined,opts);
   if(result.isError)throw Error('Groww MCP could not return a quote for this symbol.');
   return {tool:t.name,summary:result.structuredContent?JSON.stringify(result.structuredContent,null,2).slice(0,5000):(result.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('\n').slice(0,5000)};
  }throw Error('No compatible read-only quote tool was exposed by this Groww account.');
 });
}
