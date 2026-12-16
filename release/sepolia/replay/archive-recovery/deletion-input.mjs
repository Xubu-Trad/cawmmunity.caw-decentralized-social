// Experimental only. Always start from the *complete* verified plan.
// No reduced file set is fed to the ordinary reader or persisted as a witness.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';
import {addresses,census} from '../portable-inputs/prestate.mjs';
import {branches,needed,pathKeys} from '../portable-inputs/branches.mjs';
import {serialize} from '../portable-inputs/serialize.mjs';

const {keccak256,decodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const read=file=>decode(snapshot(file));
export const write=(dir,key,value)=>writeFileSync(join(dir,key+'.json'),JSON.stringify(value)+'\n',{flag:'wx',mode:0o600});
export const hash=x=>sha(Buffer.from(JSON.stringify(x)));
export const scratch=()=>mkdtempSync(join(tmpdir(),'caw-trial-'));

export async function prepare(block,cache){
  const data=await census(block,'files',cache);
  const {header,witness,stats}=data;
  const envelope=read(join(cache,'payload.json'));
  const raw=envelope.data.message.payload.block_access_list;
  const rows=decodeRlp(raw),queries=addresses(raw,header.blockAccessListHash);
  const base=new Set(),records=new Map();
  for(const [i,{address,keys}] of queries.entries()){
    for(let j=0;j===0 || j<keys.length;j+=8){
      const proof=read(join(cache,'proof-'+i+'-'+j+'.json'));
      branches(address,rows[i][1],proof.storageProof,records);
      for(const node of proof.accountProof)base.add(node);
      for(const entry of proof.storageProof)for(const node of entry.proof)base.add(node);
    }
  }
  const plan=pathKeys(needed(records,base));
  const n=plan.length;
  assert.equal(n,stats.supplementalResponses);
  assert.equal(n,block===12332195?3:4);
  assert.equal(new Set(plan.map(p=>p.hash)).size,n);
  assert.deepEqual(witness.state.slice(0,-n),[...base]);
  const nodes=witness.state.slice(-n);
  assert.deepEqual(nodes.map(x=>keccak256(x)),plan.map(p=>p.hash));
  const full=serialize(data,envelope);
  function subset(mask){
    assert.ok(Number.isInteger(mask) && mask>=0 && mask<2**n);
    const chosen=(_,i)=>!!(mask & (1<<i));
    const state=[...base,...nodes.filter(chosen)];
    const candidate={...witness,state};
    const encoded=serialize({...data,witness:candidate},envelope);
    assert.equal(full.requestRoot,encoded.requestRoot);
    if(mask===2**n-1)assert.ok(full.input.equals(encoded.input));
    else assert.notEqual(full.sha256,encoded.sha256);
    return {mask,included:plan.filter(chosen).map(p=>p.path),
      absent:plan.filter((p,i)=>!chosen(p,i)),witness:candidate,...encoded};
  }
  return {block,cache,data,queries,plan,rows,base:[...base],nodes,full,subset};
}
