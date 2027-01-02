// First use from two independently operated local client pairs. No public
// endpoint, RPC credential, signer, application account or archive lookup.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {local} from './advance-source.mjs';
import {localReader,material} from './advance-fetch.mjs';
import {collect} from './operator.mjs';
import {clock,digest,encode,hash,open,store,stamp} from './collect.mjs';
import {provenance,observation,query,freeze,verifyEntry} from './entry-proof.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'offline verifier');
const port=x=>typeof x==='string'&&/^[1-9][0-9]{3,4}$/.test(x)&&+x>=1024&&+x<=65535;
function save(path,x,limit){
  const data=encode(x);
  assert(data.length<=limit,'packet limit');
  return store(path,data);
}
function read(data,n){
  const pins=data.filter((x,i)=>i%2);
  assert(data.length===2*n&&pins.every(digest)&&new Set(pins).size===n,'distinct external pins');
  return pins.map((p,i)=>open(data[2*i],p,[16384,524288,524288,4096,1048576][i]));
}
function window(point,begin,end,live){
  assert(end>=begin&&(!live||end<point.expires),'comparison expired or clock rollback');
}
export async function sample(policy,side,el,cl,error){
  const id=provenance(policy,true),began=clock();
  assert(['a','b'].includes(side)&&port(el)&&port(cl)&&el!==cl&&policy.at+error<began-error,
    'station and two different explicit local ports');
  const channel=local(el);
  try{
    const read=async()=>{
      assert.equal(await channel.rpc('eth_chainId',[]),'0xaa36a7');
      assert.equal(await channel.rpc('eth_syncing',[]),false);
      const {transactions,withdrawals,uncles,size,totalDifficulty,...head}=
        await channel.rpc('eth_getBlockByNumber',['finalized',false]);
      return head;
    };
    const head=await read();
    const {params}=query(head,began);
    const proof=await channel.rpc('eth_getProof',params);
    const client=await collect(cl);
    assert.deepEqual(await read(),head,'changed execution head');
    const row={schema:'caw/sepolia/entry-observation/1',network:11155111,
      policy:id,side,began,at:clock(),head,proof,client};
    await observation(policy,row,side,clock(),true,error);
    return row;
  }finally{channel.close()}
}

// Verify the actual reservations and raw proofs before reading the later
// archive. Never use the human-readable report as input to another check.
export async function outsidePair(data,error,now,live){
  const [p,a,b,r,w]=read(data,5);
  assert(r.held.error===error,'different clock margin');
  const result=await verifyEntry(p,a,b,r,w,now,live);
  window(result.point,now,clock(),live);
  return result;
}

export async function run(args){
  const [op,seconds,...data]=args;
  const began=clock(),error=Number(seconds);
  assert(/^[1-9][0-9]?$/.test(seconds)&&error<=60,'explicit clock allowance');
  const flags={publicTransactions:false,signingEnabled:false,initialTrustEstablished:false,
    independentCustody:false,operatorIdentityVerified:false,archiveRequests:0};
  if(op==='observe'){
    assert(data.length===6);
    const [p]=read(data.slice(0,2),1),[, ,side,el,cl,out]=data;
    const row=await sample(p,side,el,cl,error);
    return {scope:'ONE_LOCAL_PAIR',side,began:row.began,at:row.at,sha256:save(out,row,524288),...flags};
  }
  if(op==='reserve'){
    offline();
    const out=data.pop(),[p,a,b]=read(data,3);
    const lock=await freeze(p,a,b,error,began,began,true);
    window(lock.point,began,clock(),true);
    return {scope:'PRIOR_OBSERVATIONS_ONLY',sha256:save(out,lock,4096),
      slot:lock.point.slot,root:lock.point.root,finalized:lock.point.finalized,
      signedRoot:lock.point.signedRoot,expiresExclusive:lock.point.expires,...flags};
  }
  if(op==='collect'){
    const out=data.pop(),cl=data.pop(),[p,a,b,r]=read(data,4);
    assert(port(cl)&&r.held.at+error<began-error,'local port or reservation order');
    const held=await freeze(p,a,b,error,r.held.at,began,true);
    assert.deepEqual(r,held);
    const start=clock();
    window(r.point,began,start,true);
    const raw=await material(r.point,r.point,a.head,localReader(cl));
    const proof={schema:'caw/sepolia/entry-finality/1',lock:hash(encode(r)),began:start,...raw};
    await verifyEntry(p,a,b,r,proof,clock(),true);
    window(r.point,start,clock(),true);
    return {scope:'SIGNED_PROOF_PENDING_COLD_REPLAY',sha256:save(out,proof,1048576),...flags};
  }
  assert(op==='current'||op==='historical','explicit mode');
  offline();
  const live=op==='current';
  const {point,tip,at}=await outsidePair(data,error,began,live);
  const end=clock();
  window(point,began,end,live);
  return {scope:live?'TIMELY_RELATIVE_TO_LOCAL_OPERATOR_PINS':'HISTORICAL_ONLY',
    network:11155111,start:point.slot,root:point.root,finalized:point.finalized,
    signedRoot:tip.root,signatureSlot:tip.signatureSlot,participants:tip.participants,
    rotations:tip.rotations,execution:tip.height,hash:tip.hash,stateRoot:tip.stateRoot,
    checkedAt:live?end:null,rootAgeAtProof:at-stamp(point.slot),
    finalityAgeAtProof:at-stamp(point.finalized),rootAgeNow:live?end-stamp(point.slot):null,
    uncertaintySeconds:error,expiresExclusive:point.expires,...flags};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  run(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the local clients, control records, external pins, age and finality.');
    process.exitCode=2;
  });
}
