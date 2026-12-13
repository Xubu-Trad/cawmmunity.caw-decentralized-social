import {setTimeout as sleep} from 'node:timers/promises';
import {read,rpc,fetchAnchor,lightClient} from './transport.mjs';
import {verifyWitnesses} from './witnesses.mjs';
import {initialize,openStore} from './checkpoint-store.mjs';
const clock=()=>Math.floor(Date.now()/1000);
function header({transactions,uncles,withdrawals,size,totalDifficulty,...rest}) { return rest; }

async function tick(store) {
  const update=await read(lightClient+'finality_update');
  const count=Math.floor(Number(update.data.signature_slot)/8192)-store.period;
  if(!Number.isInteger(count)||count<0||count>2) throw Error('Outside two-period catch-up window');
  const transitions=count ? await read(lightClient+'updates?start_period='+store.period+'&count='+count) : [];
  if(!Array.isArray(transitions)||transitions.length!==count) throw Error('Missing transition');
  const hash=update.data.finalized_header.execution_block_hash;
  if(typeof hash!=='string'||!/^0x[0-9a-f]{64}$/.test(hash)) throw Error('Missing execution hash');
  const execution=header(await rpc('eth_getBlockByHash',[hash,false]));
  return store.accept({transitions,update,execution},clock());
}
const log=value=>console.log(JSON.stringify(value));
async function main(args) {
  const [mode,path,root,s,b]=args;
  if(!path||path===':memory:'||!/^0x[0-9a-f]{64}$/.test(root)||
    !(mode==='init' && args.length===5 && [s,b].every(x=>/^[1-9][0-9]{0,9}$/.test(x)) ||
      ['once','watch','inspect'].includes(mode) && args.length===3))
    throw Error('follow.mjs init FILE ROOT SLOT CHILD or once|watch|inspect FILE ROOT');
  if(mode==='init') {
    const slot=Number(s),child=Number(b);
    const witnesses=await fetchAnchor(root,slot,child);
    verifyWitnesses(root,slot,child,witnesses,clock());
    witnesses.block=header(witnesses.block);
    witnesses.finalized=header(witnesses.finalized);
    const bootstrap=await read(lightClient+'bootstrap/'+root);
    initialize(path,root,{bootstrap,witnesses,slot,child,at:clock()});
    log({status:'initialized',slot,root,deploymentEnabled:false});
    return;
  }
  const store=openStore(path,root,clock());
  try {
    log({status:'restored',historical:true,generation:store.generation,period:store.period,
      slot:store.tip?.finalizedSlot,hash:store.tip?.finalizedBeaconRoot,deploymentEnabled:false});
    if(mode==='inspect') return;
    if(mode==='once') return log(await tick(store));
    const stop=new AbortController();
    for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>stop.abort());
    while(!stop.signal.aborted) {
      try { log(await tick(store)); }
      catch(error) { console.error('No new verification. Retaining previous checkpoint.',error.message); }
      await sleep(60000,null,{signal:stop.signal}).catch(e=>{if(!stop.signal.aborted) throw e;});
    }
  } finally {store.close();}
}
main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
