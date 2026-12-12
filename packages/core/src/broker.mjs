// Orders. Two brokers with the same three calls: Groww with real money, and a dry run that only pretends.
// Field names and values are from Groww's Trade API documentation (groww.in/trade-api/docs/curl/orders).
// Every order is NSE cash, intraday (MIS), valid for the day, and carries our own reference id.
import {post,get} from './groww.mjs';

export const done=new Set(['EXECUTED','COMPLETED']);
export const dead=new Set(['REJECTED','FAILED','CANCELLED']);

export function growwBroker(){
 return {
  name:'Groww',
  async place({ref,symbol,side,type,qty,trigger}){
   const r=await post('/v1/order/create',{trading_symbol:symbol,quantity:qty,validity:'DAY',exchange:'NSE',segment:'CASH',product:'MIS',order_type:type,transaction_type:side,order_reference_id:ref,...(trigger?{trigger_price:trigger}:{})});
   return {id:r.groww_order_id,status:r.order_status};
  },
  async detail(id){
   const r=await get('/v1/order/detail/'+encodeURIComponent(id),{segment:'CASH'});
   return {status:r.order_status,filled:Number(r.filled_quantity)||0,avg:Number(r.average_fill_price)||null};
  },
  async cancel(id){
   const r=await post('/v1/order/cancel',{segment:'CASH',groww_order_id:id});
   return {status:r.order_status};
  }
 };
}

// Fills at the live price, keeps its orders in `store` so a restart does not lose them. Nothing leaves this computer.
export function dryBroker(store,priceOf){
 store.orders??={};
 return {
  name:'Dry run',
  async place({ref,symbol,side,type,qty,trigger}){
   const id='DRY'+ref;
   const o={id,symbol,side,type,qty,trigger,status:'OPEN',filled:0,avg:null};
   if(type==='MARKET'){o.avg=await priceOf(symbol);o.filled=qty;o.status='EXECUTED';}
   store.orders[id]=o;
   return {id,status:o.status};
  },
  async detail(id){
   const o=store.orders[id];if(!o)throw Error('Unknown dry-run order.');
   if(o.status==='OPEN'&&o.type==='SL_M'&&(await priceOf(o.symbol))<=o.trigger){o.status='EXECUTED';o.filled=o.qty;o.avg=o.trigger;}
   return {status:o.status,filled:o.filled,avg:o.avg};
  },
  async cancel(id){
   const o=store.orders[id];if(!o)throw Error('Unknown dry-run order.');
   if(o.status==='OPEN')o.status='CANCELLED';
   return {status:o.status};
  }
 };
}
