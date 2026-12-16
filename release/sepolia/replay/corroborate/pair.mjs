// Compare verified results, never untrusted provider fields. Source labels
// cannot prove that the operators behind the responses are independent.
import {verify} from './witness.mjs';
import {check} from './by-height.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [policy,history,dir,pin,height,one,digestA,two,digestB,...extra]=process.argv.slice(2);
assert(!extra.length && /^[1-9][0-9]{0,9}$/.test(height));
assert(digestA!==digestB,'repeating the same bytes does not give a second representation');
const start=await verify(dir,policy,history,pin,false);
async function open(file,digest){
  const b=snapshot(file,2*1024*1024);
  assert.equal(createHash('sha256').update(b).digest('hex'),digest);
  return check(start,Number(height),decode(b));
}
const a=await open(one,digestA),b=await open(two,digestB);
assert.deepEqual(a,b);
console.log(JSON.stringify({commonResult:a,observedSlot:start.checkpoint,
  historicalOnly:true,packets:[digestA,digestB],decodedAgreement:true,
  independentOperationEstablished:false,initialTrustEstablished:false},null,2));
