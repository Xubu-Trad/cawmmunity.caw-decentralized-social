// Replay public account proof omissions against the two test roots.
// Fixed fixture controls only. Run the signed reader for actual evidence.
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {place} from './shuffled-pilot.mjs';
import {refill,priorRows,writer} from './refill.mjs';

const first={height:12373674,
  hash:'0x2686d4621bcd4810dd53840f6cc31867837f2ffc94ca1d31cb0fef34a88a0912',
  stateRoot:'0x870ce576e058177b5e364c6d16c3d135cb487e03cf4158d1bc37a24bdaa2dc91'};
const last={height:12378167,
  hash:'0x7fac49de79a684aa4a54a153455763d0a01d82c30c99e38f223bcbeffba6ce75',
  stateRoot:'0xc718d44d566b9c4ffa7ba99e67f0a7994fd3a462b7084c9fa75552c79e629dbd'};

export async function controls(proofs){
  const raw=decode(snapshot(join(proofs,'unordered.json'),2<<20));
  const both=place(raw,first,last);
  assert(both.every(v=>v.accounts?.length===4));
  const requests=new Map();
  for(const [i,p] of [first,last].entries())for(const row of both[i].accounts){
    requests.set(p.hash+'/'+row.address,row);
  }
  assert.equal(requests.size,8);
  let attempted=0,accountQueries=0;
  for(const keep of [[],...raw.map(r=>raw.filter(q=>q!==r)),
    ...both.map(r=>r.accounts),raw.slice(1,4),raw.slice(4,7)]){
    const seen=new Set();
    const {rows,fetched}=await refill(keep,first,last,async(method,params)=>{
      if(method==='eth_chainId')return '0xaa36a7';
      assert.equal(method,'eth_getProof');
      const [address,slots,at]=params;
      assert.deepEqual(slots,[]);
      assert.equal(at.requireCanonical,true);
      const k=at.blockHash+'/'+address;
      assert(requests.has(k)&&!seen.has(k)&&!keep.includes(requests.get(k)));
      seen.add(k);
      return requests.get(k);
    });
    assert.equal(seen.size,8-keep.length);
    assert.equal(fetched.length,seen.size);
    assert.deepEqual(place(rows,first,last),both);
    attempted++;
    accountQueries+=seen.size;
  }
  const ask=value=>async m=>m==='eth_chainId'?'0xaa36a7':value;
  const target=both[0].accounts[0];
  const another=both[1].accounts[0];
  assert.equal(another.address,target.address);
  await assert.rejects(()=>refill([],first,last,ask(another)),/wrong point/);
  await assert.rejects(()=>refill([],first,last,ask({...target,balance:'0x0'})),/unknown or ambiguous/);
  await assert.rejects(()=>refill([],first,last,ask(both[0].accounts[1])),/unexpected account/);
  // Stop after three accepted responses. Never import a balance from the
  // interrupted attempt. Then poison the old copy and check it fails closed.
  const root=mkdtempDisposableSync(join(tmpdir(),'proof-stop-'));
  try{
    const pending=join(root.path,'stop'),out=join(root.path,'finish');
    let count=0;
    const server=async(m,p)=>{
      if(m==='eth_chainId')return '0xaa36a7';
      if(++count===4)throw Error('test interruption');
      return requests.get(p[2].blockHash+'/'+p[0]);
    };
    await assert.rejects(()=>refill([],first,last,server,writer(pending)),/test interruption/);
    assert(!existsSync(join(pending,'proofs'))&&!existsSync(join(pending,'path')));
    const held=priorRows(pending);
    assert.equal(held.length,3);
    const done=await refill(held,first,last,server,writer(out));
    assert.equal(done.fetched.length,5);
    assert.equal(count,9);
    assert.deepEqual(place(done.rows,first,last),both);
    const none=async()=>assert.fail('no additional proof requests expected');
    const again=await refill(priorRows(out),first,last,none);
    assert.equal(again.fetched.length,0);
    const f=join(pending,'candidates/0.json');
    const data=JSON.parse(readFileSync(f));
    writeFileSync(f,JSON.stringify({...data,accountProof:[]}));
    await assert.rejects(()=>refill(priorRows(pending),first,last,none),/unknown or ambiguous/);
  }finally{root.remove()}
  return {scope:'FIXED_ROOT_REFILL_CONTROLS',attempted,accountQueries,stoppedAfter:3,
    afterResume:5,completeRetryQueries:0,damagedRetryRejected:true,
    unnecessaryAccountQueries:0,rejectedWrongPointValueOrTarget:3,
    signedHistoryChecked:false,publicTransactions:false};
}
// CLI-only test: stop before the fourth account response in an offline
// replay. A successful deliberate stop has status 75 and empty stdout.
async function command([one,two,three,...extra]){
  if(one!=='--stop-after-three'){
    assert(two===undefined);
    return controls(one);
  }
  assert(two&&three&&!extra.length);
  const input=decode(snapshot(join(two,'unordered.json'),2<<20));
  const sets=place(input,first,last);
  const responses=new Map();
  for(const [i,p] of [first,last].entries())for(const item of sets[i].accounts){
    responses.set(p.hash+'/'+item.address,item);
  }
  let n=0;
  await refill([],first,last,async(method,args)=>{
    if(method==='eth_chainId')return '0xaa36a7';
    assert.equal(method,'eth_getProof');
    if(++n===4)process.exit(75);
    return responses.get(args[2].blockHash+'/'+args[0]);
  },writer(three));
  assert.fail('test did not interrupt');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  command(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Expected a complete example with the two public roots.');
    process.exitCode=1;
  });
}
