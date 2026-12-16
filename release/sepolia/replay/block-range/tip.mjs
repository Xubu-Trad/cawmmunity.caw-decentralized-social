// The two servers can be operated and switched off independently.
// Phase one only needs old block bodies and raw transactions. Phase two
// asks for four address proofs at a single pinned tip, never earlier state.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bodies,paths,localArchive} from './collect.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const save=(file,data)=>writeFileSync(file,data,{flag:'wx',mode:0o600,flush:true});
function invoke(bin,args,input){
  return execFileSync(resolve(bin),args,{input,stdio:['pipe','pipe','pipe'],env:{},
    timeout:90000,killSignal:'SIGKILL',maxBuffer:16*1024*1024});
}
export function executable(bin,lock,mode,n,tip,at,nodes,blocks,name){
  assert(['--rewind','--rlp'].includes(mode));
  return JSON.parse(invoke(bin,['--checks',mode,String(n),tip,resolve(lock),String(at),resolve(nodes),
    ...(name?[name]:[])],blocks));
}
export async function gather(reader,convert,lock,readBlocks,readState,n,tip,out,disconnected=()=>{}){
  const rows=await bodies(readBlocks,n,tip);
  const blocks=invoke(convert,['blocks'],JSON.stringify({blocks:rows}));
  const contracts=JSON.parse(invoke(reader,['--plan',String(n),tip,resolve(lock)],blocks));
  await disconnected('blocks');
  assert.equal(await readState('eth_chainId',[]),'0xaa36a7');
  const accounts=await paths(readState,contracts,tip);
  const nodes=invoke(convert,['nodes'],JSON.stringify({accounts}));
  await disconnected('state');
  return restore(reader,lock,n,tip,out,blocks,nodes);
}

export function restore(reader,lock,n,tip,out,blocks,nodes){
  // Verify before touching the destination. Untrusted servers can supply
  // malformed data. The selected anchor and build lock come from the caller.
  const work=mkdtempSync(join(tmpdir(),'caw-check-'));
  let digest;
  try{
    const file=join(work,'proofs');
    save(file,nodes);
    const full=executable(reader,lock,'--rlp',n,tip,n,file,blocks);
    assert.equal(full.Scope,'LOCAL_RLP_CONTRACT_REPLAY');
    assert.equal(full.Verified.head,tip);
    assert.equal(full.Verified.height,n);
    assert.equal(full.Verified.contractsMatched,4);
    assert.match(full.Digest,/^[0-9a-f]{64}$/);
    digest=full.Digest;
  }finally{rmSync(work,{recursive:true,force:true})}
  const info={scope:'LOCAL_LAST_STATE_ONLY',end:n,anchor:tip,endReport:digest,
    blocksSha256:sha(blocks),nodesSha256:sha(nodes),accountProofs:4,
    previousProofs:0,receiptInputs:0,applicationCalls:0,nameQueries:0,
    publicTransactions:false,separateCustodyProved:false,worldStateProved:false};
  mkdirSync(out,{mode:0o700});
  save(join(out,'blocks.rlp'),blocks);
  save(join(out,'end.nodes'),nodes);
  save(join(out,'complete.json'),JSON.stringify(info,null,2)+'\n');
  return info;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [reader,convert,lock,blockUrl,stateUrl,end,tip,dir,...extra]=process.argv.slice(2);
  try{
    assert(!extra.length&&dir&&/^[1-9][0-9]{0,3}$/.test(end));
    console.log(JSON.stringify(await gather(reader,convert,lock,localArchive(blockUrl),
      localArchive(stateUrl),Number(end),tip,dir),null,2));
  }catch{
    console.error('INCOMPLETE. Use tip.mjs READER CONVERT LOCK BLOCK_RPC STATE_RPC END HEAD NEW_FOLDER. Check both local sources and the separate anchor.');
    process.exitCode=1;
  }
}
