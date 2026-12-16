// Operator-selected read-only local connections. Never request a particular
// name, an account key, a transaction, or access to an application API.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {localArchive} from '../block-range/collect.mjs';
import {checkBatch,inspect} from './read.mjs';
import {l1,l2,profile,ethereumLedger,baseLedger,profileKeys,l1Keys,l2Keys} from './pins.mjs';
const hex=n=>'0x'+n.toString(16);
export async function recover(folder,engine,ethereum,base,other){
  assert(ethereum!==base&&base!==other&&ethereum!==other);
  mkdirSync(folder,{mode:0o700});
  const save=(name,value)=>writeFileSync(resolve(folder,name+'.json'),JSON.stringify(value)+'\n',{flag:'wx',mode:0o600});
  for(const [tag,read,pin] of [['ethereum',ethereum,l1],['base',base,l2],['second',other,l2]]){
    assert.equal(await read('eth_chainId',[]),hex(pin.chain));
    const block=await read('eth_getBlockByNumber',[hex(pin.height),false]);
    assert(block.hash===pin.hash&&block.stateRoot===pin.root&&block.number===hex(pin.height));
    save(tag+'-header',block);
  }
  for(const [tag,read,pin,target,keys,size] of [
    ['ethereum',ethereum,l1,profile,profileKeys,18],
    ['ledger',ethereum,l1,ethereumLedger,l1Keys,79],
    ['base',base,l2,baseLedger,l2Keys,20]]){
    for(let offset=0;offset<keys.length;offset+=size){
      const batch=keys.slice(offset,offset+size);
      const packet=await read('eth_getProof',[target.address,batch,hex(pin.height)]);
      checkBatch(packet,target,pin.root,batch);
      save(tag+'-range-'+offset,packet);
    }
  }
  const {report}=inspect(folder,engine);
  save('complete',report);
  return report;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [dest,engine,a,b,c,...extra]=process.argv.slice(2);
  try{
    assert(c&&!extra.length&&new Set([a,b,c]).size===3);
    console.log(JSON.stringify(await recover(dest,engine,localArchive(a),localArchive(b),localArchive(c)),null,2));
  }catch{
    console.error('INCOMPLETE. acquire.mjs NEW_FOLDER GETH_CHECK ETH_RPC BASE_RPC OTHER_BASE_RPC');
    process.exitCode=1;
  }
}
