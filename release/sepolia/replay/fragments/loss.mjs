// Measure a real parent with its ordinary inputs, then remove records. The
// holder supplies raw records only, never a request list or expected amounts.
import assert from 'node:assert/strict';
import {mkdirSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';
import {readRecord,pathOf} from '../block-range/parts/capture.mjs';
import {repair} from './parent.mjs';
import {packRaw} from './repair.mjs';
import {select} from './fill.mjs';

const size=s=>s.length/2-1;
function measure(files,parts,root){
  const counts=new Map();
  let expanded=0;
  let slots=0,supplemental=0,codes=0;
  for(const [name,data] of files){
    if(typeof data==='string'){codes++;continue}
    if(name.startsWith('sibling-'))supplemental++;
    slots+=data.storageProof.length;
    const seen=new Set();
    for(const path of [data.accountProof,...data.storageProof.map(x=>x.proof)]){
      for(const v of path){
        expanded+=size(v);
        seen.add(v);
      }
    }
    // Count requests, not positions. One RPC response can open many keys.
    for(const raw of seen)counts.set(raw,1+(counts.get(raw)??0));
  }
  const proofRequests=files.length-codes;
  const nodes=parts.flatMap(p=>p.nodes);
  assert.equal(nodes.length,counts.size);
  const fanout={};
  for(const n of counts.values())fanout[n]=(fanout[n]??0)+1;
  assert.equal(counts.get(root),proofRequests);
  const bytes=a=>a.reduce((n,v)=>n+size(v),0);
  const first=files.find(([name])=>name==='proof-0-0.json')[1];
  const original=new Set([...first.accountProof,...first.storageProof.flatMap(t=>t.proof)]);
  const only=[...original].filter(v=>counts.get(v)===1);
  return {accountBatches:proofRequests-supplemental,supplemental,storagePaths:slots,codes,
    expandedProofBytes:expanded,distinctProofBytes:bytes(nodes),distinctNodes:counts.size,
    codeBytes:bytes(parts.flatMap(p=>p.code)),requestsPerNode:fanout,
    firstBatch:{distinctNodes:original.size,uniqueToBatch:only.length,unsharedBytes:bytes(only)}};
}

export async function testLoss(number,folder,out){
  const dir=pathOf(folder);
  const names=readdirSync(dir).filter(s=>/^(proof-[0-9]+-[0-9]+|(?:code|sibling)-0x[a-f0-9]{64})\.json$/.test(s)).sort();
  assert(names.includes('proof-0-0.json')&&names.length<=1100);
  const files=names.map(name=>[name,readRecord(join(dir,name))]);
  const parts=packRaw(files.map(([,record])=>record));
  assert(parts.length<16);
  const root=files.find(([name])=>name==='proof-0-0.json')[1].accountProof[0];
  assert.equal(hash(root),readRecord(join(dir,'parent.json')).stateRoot);
  const metrics=measure(files,parts,root);
  const program=parts.flatMap(p=>p.code)[0];
  assert(program);
  const without=parts.map(p=>({nodes:p.nodes.filter(n=>n!==root),code:p.code.filter(c=>c!==program)}));
  // Exercise the same on-disk reader as a separate archive holder.
  function write(stem,part){
    const file=join(out,stem+'.json');
    writeFileSync(file,JSON.stringify(part)+'\n',{flag:'wx',mode:0o600,flush:true});
    return file;
  }
  const remaining=without.map((part,i)=>write('available-'+i,part));
  const gap=await repair(number,dir,join(out,'missing-root'),remaining);
  assert.equal(gap.status,'INCOMPLETE');
  assert.equal(gap.unresolved,metrics.accountBatches);
  assert.deepEqual(gap.missing.map(r=>[r.kind,r.hash,r.blocked]),[['node',hash(root),metrics.accountBatches]]);
  const a=select(parts,gap.missing);
  assert.deepEqual(a.part,{nodes:[root],code:[]});
  const next=await repair(number,dir,join(out,'missing-program'),[...remaining,write('root',a.part)]);
  assert.equal(next.status,'INCOMPLETE');
  assert.deepEqual(next.missing.map(r=>[r.kind,r.hash,r.blocked]),[['code',hash(program),1]]);
  assert.equal(next.unresolved,1);
  const b=select(parts,next.missing);
  assert.deepEqual(b.part,{nodes:[],code:[program]});
  const done=await repair(number,dir,join(out,'repaired'),[...remaining,write('both',{...a.part,code:b.part.code})]);
  assert.equal(done.status,'PASS_WITHIN_SCOPE');
  assert.equal(done.restored[0].written,metrics.accountBatches);
  assert.equal(done.restored[1].written,metrics.supplemental+metrics.codes);
  return {scope:'LOCAL_REMOVAL_FROM_RETAINED_SEPOLIA_INPUTS',block:number,metrics,
    missingRootBlockedAtFirstStage:gap.unresolved,restoredNodeBytes:a.bytes,
    missingProgramBlockedAtSecondStage:next.unresolved,restoredProgramBytes:b.bytes,
    restoredInputSha256:done.inputSha256,executionVerified:false,operatorIndependenceEstablished:false,
    initialTrustEstablished:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [n,folder,out,...other]=process.argv.slice(2);
    assert(['12332195','12333044'].includes(n)&&!other.length&&out);
    mkdirSync(out,{mode:0o700});
    const report=await testLoss(+n,folder,pathOf(out));
    console.log(JSON.stringify(report,null,2));
  }catch{
    console.error('INCOMPLETE. loss.mjs HEIGHT ORDINARY_INPUTS NEW_PRIVATE_FOLDER');
    process.exitCode=1;
  }
}
