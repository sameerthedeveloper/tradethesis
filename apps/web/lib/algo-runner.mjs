// Runs the auto trader inside the server. Its whole state lives in .data/algo.json, so a restart does not forget it.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {history,match,quote,growwEnabled} from '@tradethesis/core/groww.mjs';
import {growwBroker,dryBroker} from '@tradethesis/core/broker.mjs';
import {normalize,ist} from '@tradethesis/core/engine.mjs';
import {dataDir} from '@tradethesis/core/datadir.mjs';
import {tick,arm,panic,recover,halt,cleanConfig,defaults,emptyState,liveBlockers,note,LIMITS,PHRASE} from '@tradethesis/core/algo.mjs';

const every=15000;
const g=globalThis.__algo??={timer:null,busy:false,data:null,loaded:false};
const file=()=>join(dataDir(),'algo.json');

async function load(){
 if(g.data)return g.data;
 try{const d=JSON.parse(await readFile(file(),'utf8'));g.data={config:cleanConfig(d.config??defaults),state:{...emptyState(),...d.state}};}
 catch{g.data={config:{...defaults},state:emptyState()};}
 return g.data;
}
async function save(){
 await mkdir(dataDir(),{recursive:true});
 const tmp=file()+'.tmp';await writeFile(tmp,JSON.stringify(g.data),{mode:0o600});await rename(tmp,file());
}
const instrument=symbol=>match(symbol,'NSE');
async function price(symbol){const q=await quote(await instrument(symbol));if(!Number.isFinite(q.price))throw Error('No live price for '+symbol+'.');return q.price;}
async function bars(symbol){const today=ist(Date.now()).slice(0,10);return normalize(await history(await instrument(symbol),today,today,'5minute',15000)).bars;}

const context=async()=>{
 const d=await load(),live=d.state.armed?.mode==='live';
 return {state:d.state,config:d.config,now:Date.now(),bars,quote:price,save,broker:live?growwBroker():dryBroker(d.state.dry,price)};
};
async function pass(){
 if(g.busy)return;
 g.busy=true;
 try{const c=await context();await tick(c);if(!c.state.armed)stop();}
 catch(e){const d=await load();note(d.state,Date.now(),'Error: '+e.message,'bad');await save().catch(()=>{});}
 finally{g.busy=false;}
}
function start(){if(!g.timer){g.timer=setInterval(pass,every);g.timer.unref?.();}}
function stop(){if(g.timer){clearInterval(g.timer);g.timer=null;}}

// Called on every status request, so an armed trader comes back after the server restarts.
export async function status(){
 const d=await load();
 if(!g.loaded){g.loaded=true;if(d.state.armed){await recover(await context());await save();if(d.state.armed)start();}}
 const today=ist(Date.now()).slice(0,10);
 return {
  config:d.config,limits:LIMITS,phrase:PHRASE,groww:growwEnabled(),
  liveAllowed:process.env.GROWW_ALLOW_LIVE_ORDERS==='1',
  blockers:liveBlockers({state:d.state,config:d.config,env:process.env,groww:growwEnabled(),today}),
  dryDays:d.state.dryDays.length,
  armed:d.state.armed,halted:d.state.halted,running:!!g.timer,lastTick:d.state.lastTick,
  pnl:d.state.pnl,trades:d.state.trades,positions:Object.values(d.state.positions),log:d.state.log.slice(0,60),day:d.state.day
 };
}

export async function act(body){
 const d=await load(),now=Date.now(),today=ist(now).slice(0,10);
 switch(body.action){
  case 'config':{
   if(d.state.armed)throw Error('Stop the trader before changing its settings.');
   d.config=cleanConfig(body.config);await save();return;
  }
  case 'arm':{
   if(!growwEnabled())throw Error('Connect Groww first. The trader needs real prices, even for a dry run.');
   const mode=body.mode==='live'?'live':'dry';
   if(!d.config.symbols.length)throw Error('Pick at least one stock.');
   if(mode==='live'){
    const why=liveBlockers({state:d.state,config:d.config,env:process.env,groww:true,today});
    if(why.length)throw Error(why[0]);
    if(body.phrase!==PHRASE)throw Error(`Type ${PHRASE} exactly to confirm.`);
    if(body.capital!==d.config.capital)throw Error('The capital you confirmed does not match the saved setting.');
    await price(d.config.symbols[0]);   // proves Groww answers before real money is involved
   }
   arm(d.state,mode,now);await save();start();setTimeout(pass,50);return;
  }
  case 'disarm':{
   // Stops watching. Open positions keep their stop at the broker, and are listed so they are not forgotten.
   d.state.armed=null;note(d.state,now,'Disarmed. '+(Object.keys(d.state.positions).length?'Open positions keep their stop loss at the broker until you close them.':''));await save();stop();return;
  }
  case 'panic':{await panic(await context());await save();stop();return;}
  case 'reset':{
   if(d.state.armed)throw Error('Stop the trader first.');
   if(Object.keys(d.state.positions).length)throw Error('A position is still recorded. Check Groww, close it, then clear.');
   d.state.halted=null;await save();return;
  }
 }
 throw Error('Unknown action.');
}
