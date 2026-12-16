import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {recover} from './acquire.mjs';
import {load,checkBatch,inspect} from './read.mjs';
import {profile,profileKeys,l1,l2,baseLedger} from './pins.mjs';

const [dir,binary,...other]=process.argv.slice(2);
assert(!other.length&&dir&&binary);
const {report,records}=inspect(dir,binary);
assert.equal(report.sha256OfCheckedSlotPairs,'6dc4c7959fe2bdc1bf76e89ad8989c00539cf467f9fc06edd7890d3db777eff2');
assert.equal(records.filter(r=>!r.mirror).length,17);
assert.equal(records.filter(r=>!BigInt(r.ledgerHolder)).length,4);
assert.equal(report.positiveWithMatchingNameAndOwner,60);
const {headers,proofs}=load(dir);
const mutations=[
  p=>p.storageProof.pop(),p=>p.storageProof.reverse(),
  p=>p.storageProof[1]=p.storageProof[0],
  p=>p.codeHash=baseLedger.code,p=>p.address=baseLedger.address,
  p=>p.accountProof.shift(),p=>p.storageProof[0].value='0x0',
  p=>p.storageProof.at(-1).proof.pop(),
  p=>p.storageProof[0].proof.push(p.storageProof[0].proof[0]),
  p=>p.storageHash=l1.root
];
const geth=(h,p)=>execFileSync(resolve(binary),[],{input:JSON.stringify({headers:h,proofs:p}),
  env:{},timeout:30000,stdio:['pipe','pipe','pipe']});
function rejects(f){assert.throws(f,e=>e.status===1&&e.stdout.length===0)}
for(const mutate of mutations){
  const p=structuredClone(proofs[0]);
  mutate(p);
  assert.throws(()=>checkBatch(p,profile,l1.root,profileKeys.slice(0,18)));
  rejects(()=>geth(headers,[p,...proofs.slice(1)]));
}
assert.throws(()=>checkBatch(proofs[0],profile,l2.root,profileKeys.slice(0,18)));
for(let i=0;i<3;i++){
  const h=structuredClone(headers);
  h[i].stateRoot=i?l1.root:l2.root;
  rejects(()=>geth(h,proofs));
}
rejects(()=>geth(headers,proofs.slice(0,-1)));
const tmp=mkdtempSync(join(tmpdir(),'external-'));
try{
  const calls={};
  function source(i){
    const p=i?l2:l1;
    return async(method,args)=>{
      calls[method]=(calls[method]||0)+1;
      assert(['eth_chainId','eth_getProof','eth_getBlockByNumber'].includes(method));
      if(method==='eth_chainId')return '0x'+p.chain.toString(16);
      const tag='0x'+p.height.toString(16);
      if(method==='eth_getBlockByNumber'){assert.deepEqual(args,[tag,false]);return headers[i]}
      const [address,keys,n]=args;
      assert(n===tag&&i!==2);
      const hit=proofs.find(b=>b.address===address&&b.storageProof[0].key===keys[0]);
      assert.deepEqual(keys,hit.storageProof.map(s=>s.key));
      return hit;
    };
  }
  assert.deepEqual(await recover(join(tmp,'complete'),binary,source(0),source(1),source(2)),report);
  assert.deepEqual(calls,{eth_chainId:3,eth_getBlockByNumber:3,eth_getProof:22});
  const completeCalls={...calls};
  await assert.rejects(recover(join(tmp,'partial'),binary,source(0),source(1),source(0)));
  assert.throws(()=>readFileSync(join(tmp,'partial/complete.json')));
  console.log(JSON.stringify({source:'OFFLINE_RETAINED_EXCHANGE',calls:completeCalls,commonRejections:mutations.length,
    badHeadersRejected:3,incompleteRejected:true,records:records.length}));
}finally{rmSync(tmp,{recursive:true,force:true})}
