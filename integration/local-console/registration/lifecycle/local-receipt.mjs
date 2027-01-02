// Only the disposable loopback lesson imports this reader. A missing receipt
// does not authorize resubmission. Never log a transaction, address or route.
import {setTimeout as pause} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';

const stop=reason=>new Error('INCOMPLETE. '+reason+
  ' This action may already have been submitted. Do not submit it again.'+
  ' No transaction was retried. Stop this disposable run. Check local Anvil before starting a fresh example.'+
  ' Keep the first result private. Priority 1 independent recovery remains on hold.');

export async function waitLocalReceipt(rpc,tx,{attempts=40,interval=50,timeout=5000}={}){
  if(!Number.isSafeInteger(attempts)||attempts<1||attempts>40||
     !Number.isSafeInteger(interval)||interval<1||interval>50||
     !Number.isSafeInteger(timeout)||timeout<1||timeout>5000||
     typeof tx!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(tx))
    throw stop('Invalid local receipt request.');
  const end=performance.now()+timeout;
  const elapsed=()=>stop('Timed out waiting for a local receipt.');
  for(let i=0;i<attempts;i++){
    const remaining=end-performance.now();
    if(remaining<=0)throw elapsed();
    let timer;
    try{
      // Bound a stalled read as well as a sequence of null responses.
      const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(elapsed()),remaining)});
      const query=Promise.resolve().then(()=>rpc('eth_getTransactionReceipt',[tx]))
        .catch(()=>{throw stop('Local receipt lookup failed.')});
      const r=await Promise.race([query,limit]);
      if(performance.now()>=end)throw elapsed();
      if(r!==null){
        if(!r||r.transactionHash!==tx||r.status!=='0x1')throw stop('Unexpected local receipt or transaction status.');
        return r;
      }
    }finally{clearTimeout(timer)}
    if(i+1<attempts){
      const wait=Math.min(interval,end-performance.now());
      if(wait<=0)throw elapsed();
      await pause(wait);
    }
  }
  throw stop('Local receipt was still missing after '+attempts+' checks.');
}
