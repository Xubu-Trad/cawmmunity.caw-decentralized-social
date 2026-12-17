// Repeat the acquisition contract with retained responses. These adapters
// serve saved packets only. They cannot demonstrate outside custody.
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {plain} from './read.mjs';
import {inspectPair,collectPair} from './matched.mjs';
import {pair} from './samples.mjs';
import {profile,profileKeys,ethereumLedger,l1Keys,baseLedger,l2Keys} from './pins.mjs';

const [sample,source,dir,engine,...rest]=process.argv.slice(2);
assert(engine&&!rest.length);
const [l1,l2]=pair(sample);
const get=k=>plain(join(source,k+'.json'));
const original=inspectPair(sample,get,engine);
const hex=n=>'0x'+n.toString(16);
const counts={};
function reader(src,pin){
  const base=pin===l2;
  counts[src]=0;
  return async(method,params)=>{
    if(method==='eth_chainId'){assert.deepEqual(params,[]);return hex(pin.chain)}
    if(method==='eth_getBlockByNumber'){
      if(src==='ba'&&params[0]===hex(pin.height-1)){
        assert.deepEqual(params,[hex(pin.height-1),false]);return get('base-parent');
      }
      assert.deepEqual(params,[hex(pin.height),false]);
      return get(src+'-header');
    }
    assert.equal(method,'eth_getProof');assert.notEqual(src,'bp');
    const [addr,keys,selector]=params;
    assert.deepEqual(selector,base?hex(pin.height):{blockHash:pin.hash,requireCanonical:true});
    const [p,all,width,kind]=base?[baseLedger,l2Keys,20,'mirror']:
      addr===profile.address?[profile,profileKeys,18,'profile']:[ethereumLedger,l1Keys,79,'ledger'];
    assert.equal(p.address,addr);assert.equal(params.length,3);
    const offset=all.indexOf(keys[0]);
    assert(offset>=0&&offset%width===0);
    assert.deepEqual(keys,all.slice(offset,offset+width));
    counts[src]++;
    return get(src+'-'+kind+'-'+offset);
  };
}
const readers=[reader('pn',l1),reader('te',l1),reader('ba',l2),reader('bp',l2)];
const recovered=await collectPair(sample,dir,engine,readers);
assert.deepEqual(recovered,original.report);
assert.deepEqual(counts,{pn:10,te:10,ba:12,bp:0});
const read=k=>plain(join(dir,k+'.json'));
assert.deepEqual(inspectPair(sample,read,engine),original);
assert.deepEqual(read('complete'),original.report);
await assert.rejects(collectPair(sample,dir,engine,readers),{code:'EEXIST'});
const absent=dir+'-absent';
await assert.rejects(collectPair(sample,absent,engine,[readers[0],readers[0],...readers.slice(2)]));
assert(!existsSync(absent));
await assert.rejects(collectPair(sample,absent,engine,[async()=>hex(l2.chain),...readers.slice(1)]));
assert(!existsSync(join(absent,'complete.json')));
console.log('Offline collection reproduced both reads. Existing destination, duplicate source and wrong chain stopped.');
