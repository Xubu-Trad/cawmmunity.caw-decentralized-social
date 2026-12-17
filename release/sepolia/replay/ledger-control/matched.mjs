// Public control, never a source of Community.CAW identity or authority.
// No RPC request takes a name. Both Ethereum response sets must stand alone.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {plain,checkBatch,inventory,replay} from './read.mjs';
import {pair} from './samples.mjs';
import {localArchive} from '../block-range/collect.mjs';
import {profile,ethereumLedger,baseLedger,profileKeys,l1Keys,l2Keys} from './pins.mjs';

const hex=n=>'0x'+n.toString(16);
const batches=[
  ['profile',profile,profileKeys,18],['ledger',ethereumLedger,l1Keys,79],
  ['mirror',baseLedger,l2Keys,20]];
const filename=(dir,k)=>join(dir,k+'.json');
export function inspectPair(sample,read,engine){
  const [l1,l2]=pair(sample);
  const previous=read('base-parent');
  const common={'base-header':read('ba-header'),'second-header':read('bp-header')};
  assert(previous && previous.hash===common['base-header'].parentHash);
  for(let j=0;j<l2Keys.length;j+=20)
    common['base-range-'+j]=read('ba-mirror-'+j);
  const reports=['pn','te'].map(origin=>{
    const inputs={...common,'ethereum-header':read(origin+'-header')};
    for(const [p, ,keys,width] of batches.slice(0,2)){
      for(let j=0;j<keys.length;j+=width)
        inputs[(p==='profile'?'ethereum':'ledger')+'-range-'+j]=read(origin+'-'+p+'-'+j);
    }
    const raw=inventory(k=>inputs[k],l1,l2,previous);
    return replay(raw,engine,l1,l2);
  });
  assert.deepEqual(reports[0],reports[1],'different account recoveries');
  const {report,records}=reports[0];
  return {records,report:{...report,scope:'HISTORICAL_TEST_DEPLOYMENTS_BY_BLOCK_TIME',
    matchingBlockTimes:true,previousBaseHash:previous.hash,previousBaseTimestamp:Number(previous.timestamp),
    ethereumProofSources:2,baseProofSourcesUsed:1,baseHeaderSources:2,
    selectedHeadersAreInputs:true,simultaneousOwnershipEstablished:false,initialTrustEstablished:false}};
}

export async function collectPair(sample,dir,engine,readers){
  const [l1,l2]=pair(sample);
  assert.equal(readers.length,4);
  assert.equal(new Set(readers).size,4);
  mkdirSync(dir,{mode:0o700});
  const put=(key,data)=>writeFileSync(filename(dir,key),JSON.stringify(data)+'\n',
    {flag:'wx',mode:0o600,flush:true});
  for (const [i,src] of ['pn','te','ba','bp'].entries()){
    const rpc=readers[i],pin=i<2?l1:l2;
    assert.equal(await rpc('eth_chainId',[]),hex(pin.chain));
    const head=await rpc('eth_getBlockByNumber',[hex(pin.height),false]);
    assert(head.hash===pin.hash&&head.stateRoot===pin.root&&head.timestamp===hex(pin.timestamp));
    put(src+'-header',head);
    if(src==='bp')continue;
    if(src==='ba'){
      const previous=await rpc('eth_getBlockByNumber',[hex(pin.height-1),false]);
      assert.equal(previous.hash,head.parentHash);
      put('base-parent',previous);
    }
    for(const [label,program,keys,width] of (i<2?batches.slice(0,2):batches.slice(2))){
      const block=i<2?{blockHash:pin.hash,requireCanonical:true}:hex(pin.height);
      for(let j=0;j<keys.length;j+=width){
        const requested=keys.slice(j,j+width);
        const raw=await rpc('eth_getProof',[program.address,requested,block]);
        checkBatch(raw,program,pin.root,requested);
        put(src+'-'+label+'-'+j,raw);
        await pause(400);
      }
    }
  }
  const {report}=inspectPair(sample,key=>plain(filename(dir,key)),engine);
  put('complete',report);
  return report;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,sample,dir,engine,...urls]=process.argv.slice(2);
    assert(engine&&((mode==='verify'&&!urls.length)||(mode==='--online'&&urls.length===4&&
      new Set(urls).size===4)));
    const report=mode==='verify'?inspectPair(sample,k=>plain(filename(dir,k)),engine).report:
      await collectPair(sample,dir,engine,urls.map(url=>localArchive(url)));
    console.log(JSON.stringify(report,null,2));
  }catch{
    console.error('INCOMPLETE. matched.mjs verify SAMPLE DIR GETH or --online SAMPLE NEW_DIR GETH ETH_A ETH_B BASE_A BASE_B');
    process.exitCode=1;
  }
}
