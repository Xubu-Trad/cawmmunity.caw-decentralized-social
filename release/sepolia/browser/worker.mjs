import {verifyFinality} from '../observer/finality.mjs';
import {beaconState} from '../observer/state.mjs';
import {inspectFundsAt} from '../../../integration/local-console/registration/verified-funds.mjs';
import {read,lightClient,rpc as request} from '../observer/transport.mjs';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {describe} from './display.mjs';

// A provider throttle may be transient. Retry only HTTP 429, with identical
// parameters and a shared budget across the whole verification.
let retries=0;
async function rpc(method,params,provider) {
  for (;;) {
    try { return await request(method,params,provider); }
    catch(error) {
      if(!error.rateLimited || retries>=2) throw error;
      const delay=[15000,30000][retries++];
      postMessage({waiting:delay/1000});
      await new Promise(resolve=>setTimeout(resolve,delay));
    }
  }
}
const now=()=>Math.floor(Date.now()/1000);
self.onmessage=async ({data:{root,name,file,provider='panda'}})=>{
  let stage='starting checkpoint';
  try {
    if(!/^0x[0-9a-f]{64}$/.test(root)) throw Error('Use a trusted beacon root.');
    if(file && file.size>1048576) throw Error('Oversize record');
    const record=file ? parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())) : null;
    if(file && (!record?.contracts || record.chainId!==11155111 || !/^[a-z0-9]{1,64}$/.test(name)))
      throw Error('Check the deployment file and username.');
    stage='Lodestar checkpoint and finality update';
    const [bootstrap,update]=await Promise.all([read(lightClient+'bootstrap/'+root),read(lightClient+'finality_update')]);
    const count=Math.floor(Number(update.data.signature_slot)/8192)-Math.floor(Number(bootstrap.data.header.beacon.slot)/8192);
    if(!Number.isInteger(count)||count<0||count>2) throw Error('Choose a more recent trusted root.');
    stage='committee updates';
    const transitions=count ? await read(lightClient+'updates?start_period='+Math.floor(Number(bootstrap.data.header.beacon.slot)/8192)+'&count='+count) : [];
    stage='execution header';
    const hash=update.data.finalized_header.execution_block_hash;
    if(!/^0x[0-9a-f]{64}$/.test(hash)) throw Error('Invalid hash');
    const query=(method,params)=>rpc(method,params,provider);
    const {transactions,uncles,withdrawals,size,totalDifficulty,...execution}=await query('eth_getBlockByHash',[hash,false]);
    stage='signature and execution link';
    const tip=verifyFinality(root,{bootstrap,transitions,update,execution},now());
    stage='beacon-roots contract storage';
    await beaconState(tip,query);
    let funds;
    if(record){
      stage='CAW code, ownership and earnings';
      funds=await inspectFundsAt(tip,record,name,query);
    }
    const expires=Math.min(1655733600+12*tip.finalizedSlot+3600,tip.executionTime+7200);
    if(now()>=expires) throw Error('Checkpoint expired.');
    const lines=describe(tip,record,name,funds);
    postMessage({lines,expires});
  } catch(error) {
    const reason=/^(Sepolia light client:|Check the deployment|Choose a more recent|Provider returned|Account proof mismatch:|Deployment check failed:|Checkpoint expired|Provider request timed out|Connection unavailable|Invalid, incomplete)/.test(error.message) ? error.message :
      /^(rpc\.sepolia\.ethpandaops\.io|ethereum-sepolia-rpc\.publicnode\.com) · eth_/.test(error.message)
        ? error.message+' Try the other execution provider.' : 'Check your inputs and provider availability.';
    postMessage({error:'Stopped at '+stage+'. '+reason});
  }
};
