// Two independently restricted processes. Neither receives an early proof,
// transaction receipt, expected result, builder database or username index.
import {copyFileSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {localArchive} from './collect.mjs';
import {executable,gather} from './tip.mjs';

const [reader,convert,lock,original,anchor,early,older,...extra]=process.argv.slice(2);
assert(!extra.length&&reader&&convert&&lock&&original&&anchor&&early&&older);
const hash=x=>createHash('sha256').update(x).digest('hex');
const summary={scope:'LOCAL_TWO_SOURCE_RECOVERY',publicTransactions:false,
  independentlyOperated:false,blocksService:null,proofService:null,controls:[]};
const work=mkdtempSync(join(tmpdir(),'tip-trial-'));
const saved=join(work,'offline');
const active=new Set();
async function provision(data){
  const dir=mkdtempSync(join(work,'source-'));
  writeFileSync(join(dir,'data'),JSON.stringify(data),{mode:0o600});
  copyFileSync(new URL('./standby.mjs',import.meta.url),join(dir,'serve.mjs'));
  const p=spawn(process.execPath,['--permission','--allow-fs-read='+dir,'serve.mjs','data'],
    {cwd:dir,stdio:['ignore','pipe','inherit'],env:{}});
  active.add(p);
  const [line]=await Promise.race([once(p.stdout,'data'),once(p,'exit').then(()=>{throw Error('source unavailable')})]);
  const rpc=localArchive(line.toString().trim());
  const calls={};
  return {rpc,calls,read:(method,params)=>{
    calls[method]=(calls[method]||0)+1;
    return rpc(method,params);
  },stop:async()=>{
    const done=once(p,'exit');
    p.kill('SIGTERM');await done;
    active.delete(p);
    rmSync(dir,{recursive:true});
    await assert.rejects(rpc('eth_chainId',[]));
  }};
}
const no=(label,fn)=>{
  assert.throws(fn,e=>e.status===1&&!e.signal&&e.stdout?.length===0);
  summary.controls.push(label);
};
try{
  const {blocks,accounts}=JSON.parse(readFileSync(original));
  const n=blocks.length;
  assert.equal(n,170);
  const addresses=blocks.slice(0,4).map(b=>b.entries[0].receipt.contractAddress);
  const stripped=blocks.map(({header,entries})=>({header,entries:entries.map(({txid,raw})=>({txid,raw}))}));
  const b=await provision({schema:'test/range-only',blocks:stripped});
  const e=await provision({schema:'test/end-only',addresses,head:anchor,accounts});
  const q=['eth_getProof',[addresses[0],[],{blockHash:anchor,requireCanonical:true}]];
  for(const [who,method,params] of [
    [b,...q],[b,'eth_getTransactionReceipt',[stripped[0].entries[0].txid]],
    [e,'eth_getBlockByHash',[anchor,false]],
    [e,'eth_getProof',[addresses[0],[],{blockHash:older,requireCanonical:true}]],
    [e,'eth_getProof',[addresses[0],['0x0'],q[1][2]]],
    [e,'eth_call',[{},'latest']]
  ])await assert.rejects(who.rpc(method,params));
  const stopped=[];
  const report=await gather(reader,convert,lock,b.read,e.read,n,anchor,saved,async which=>{
    if(which==='blocks'){assert.deepEqual(e.calls,{});await b.stop()}
    else await e.stop();
    stopped.push(which);
  });
  assert.deepEqual(stopped,['blocks','state']);
  assert.equal(active.size,0);
  assert.deepEqual(b.calls,{eth_chainId:1,eth_getBlockByHash:170,eth_getRawTransactionByHash:29});
  assert.deepEqual(e.calls,{eth_chainId:1,eth_getProof:4});
  Object.assign(summary,{blocksService:b.calls,proofService:e.calls,shutDown:stopped,unsupportedReadsRefused:6,report});
  // The only surviving source files are the raw block stream and end nodes.
  const data=readFileSync(join(saved,'blocks.rlp')),nodes=join(saved,'end.nodes');
  const rewind=(at,name='',raw=data,here=nodes,digest=anchor)=>executable(reader,lock,'--rewind',n,digest,at,here,raw,name);
  const prior=rewind(97,'nightjar');
  assert.equal(prior.Scope,'LOCAL_TIP_PROOFS_AND_REPLAY_DERIVED_HISTORY');
  assert.equal(prior.Earlier.EarlierAccountProof,false);
  assert.equal(prior.Earlier.WorldStateProved,false);
  assert.equal(prior.Earlier.Derived.contractsMatched,0);
  assert.equal(prior.Verified.contractsMatched,4);
  assert.equal(prior.Verified.height,170);
  assert.equal(prior.Digest,report.endReport);
  assert.equal(prior.Earlier.Derived.head,older);
  // Only now open the withheld file as an independent comparison.
  const separate=JSON.parse(execFileSync(resolve(reader),['97',older,resolve(lock)],
    {env:{},input:readFileSync(early),stdio:['pipe','pipe','pipe']}));
  assert.equal(separate.Verified.contractsMatched,4);
  const {contractsMatched:derivedCount,...recovered}=prior.Earlier.Derived;
  const {contractsMatched:provenCount,...oracle}=separate.Verified;
  assert.deepEqual(recovered,oracle);
  assert.equal(recovered.totalCredit,'144800000000000000000000');
  assert.equal(recovered.totalStaked,'200000000000000000000');
  assert.equal(recovered.escrow,'145000000000000000000000');
  assert.equal(prior.Verified.escrow,'0');
  assert.equal(prior.Verified.walletTokens,'111000000000000000000000');
  const frames=[];
  for(const at of [7,13,17,19,20,25,97,98,99,169]){
    const reached=rewind(at,'nightjar');
    assert.equal(reached.Digest,report.endReport);
    const r=reached.Earlier.Derived;
    const a=r.names.nightjar;
    assert.equal(a.Epoch,at<20?'1':'2');
    assert.equal(Object.keys(r.names).length,at>=13?2:1);
    assert.equal(a.posts?.length??0,at>=25?2:at>=17?1:0);
    assert.equal(a.owner,at<20?r.ownership[0].To:prior.Verified.names.nightjar.owner);
    assert.equal(r.walletNonce,at>=99?'3':at>=98?'2':at>=25?'1':'0');
    assert.equal(r.height,at);
    frames.push({at,epoch:a.Epoch,posts:a.posts?.length??0,names:Object.keys(r.names).length,
      nonce:r.walletNonce,transfers:r.ownership.length,transactions:r.transactions,
      view:hash(JSON.stringify(r))});
  }
  const flip=x=>x.slice(0,-1)+(x.endsWith('1')?'0':'1');
  const altered=Buffer.from(data);altered[altered.length-10]^=1;
  no('later bytes changed',()=>rewind(97,'nightjar',altered));
  no('end anchor changed',()=>rewind(97,'nightjar',data,nodes,flip(anchor)));
  no('missing end block',()=>rewind(97,'',data.subarray(0,-1)));
  no('earlier height absent',()=>rewind(3));
  no('later as earlier',()=>rewind(n));
  no('before first registration',()=>rewind(6));
  no('future user',()=>rewind(7,'daybreak'));
  no('unknown user',()=>rewind(97,'nonexistent'));
  const badProof=join(work,'incomplete.nodes');
  writeFileSync(badProof,readFileSync(nodes).subarray(0,-1));
  no('truncated end proof',()=>rewind(97,'',data,badProof));
  const wrongHeight=join(work,'older.nodes');
  writeFileSync(wrongHeight,execFileSync(resolve(convert),['nodes'],{env:{},input:readFileSync(early)}));
  no('withheld early proof used as end proof',()=>rewind(97,'',data,wrongHeight));
  const both=rewind(97,'daybreak');
  assert.deepEqual(both.Earlier,prior.Earlier);
  assert.deepEqual(both.Verified,prior.Verified);
  Object.assign(summary,{frames,matchedWithheldState:true,earlyDigest:separate.Digest,
    earlierMembershipProofSupplied:false,earlierProofCount:derivedCount,comparisonProofCount:provenCount,
    checkedCalls:prior.IndependentChecks.authorizations.length,transactions:prior.Verified.transactions,
    reverted:prior.Verified.reverted,countsOverlap:true,signingEnabled:false});
  console.log(JSON.stringify(summary,null,2));
}finally{
  for(const process of active)process.kill('SIGTERM');
  rmSync(work,{recursive:true,force:true});
}
