// A fragmented account witness is an alternative input format for the
// same local funded reader. No earlier proof or selected name is needed.
// The full block prefix must carry the creation transactions. Mere inclusion
// proofs never substitute for the runtime bytes regenerated during replay.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openFragments,MissingPiece} from './store.mjs';
import {assemble,Missing} from '../block-range/parts/join.mjs';
import {readRecord} from '../block-range/parts/capture.mjs';
import {ordinaryNodes} from '../block-range/ordinary.mjs';
import {restore} from '../block-range/tip.mjs';

export function split(files,count){
  assert(Number.isInteger(count)&&count>=2&&count<=16&&files.length>=1&&files.length<=16);
  const nodes=new Set();
  for(const file of files){
    const p=readRecord(file);
    assert(Array.isArray(p.accountProof)&&p.accountProof.length>=1&&p.accountProof.length<=64);
    for(const raw of p.accountProof)nodes.add(raw);
  }
  const ordered=[...nodes].sort();
  assert(ordered.length>=count);
  const parts=Array.from({length:count},()=>({nodes:[],code:[]}));
  ordered.forEach((n,i)=>parts[i%count].nodes.push(n));
  openFragments(parts);
  return parts;
}

export async function fromPieces(reader,decoder,lock,n,tip,folders,pieces,destination){
  assert(Array.isArray(pieces)&&pieces.length&&pieces.length<=16);
  const {blocks,root,request,transactions}=await assemble(reader,decoder,lock,n,tip,folders);
  const pool=openFragments(pieces);
  // This path has exactly one supplier of executable state, the creation
  // prefix. Reject a second source of code to prevent confusion about use.
  assert.equal(pool.uniquePrograms,0);
  const accounts=new Map();
  for(const a of request.targets){
    const entry=pool.proofOnly(root,a);
    assert(entry.exists&&entry.codeAvailabilityChecked===false);
    accounts.set(a,entry.proof);
  }
  const nodes=await ordinaryNodes(decoder,async(method,args)=>
    method==='eth_chainId'?'0xaa36a7':accounts.get(args[0]),n,root,request.targets);
  // restore invokes the pinned runtime checks and exact four contract-path
  // comparisons before opening the output directory.
  const checked=restore(reader,lock,n,tip,destination,blocks,nodes);
  return {...checked,transactions,programSource:'REPLAYED_CREATIONS',
    terminalStorage:'TOUCHED_SLOTS_INCLUDING_ZERO',operatorIndependenceEstablished:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,...args]=process.argv.slice(2);
    if(mode==='split'){
      const [prefix,count,...files]=args;
      assert(/^(?:[2-9]|1[0-6])$/.test(count));
      const parts=split(files,Number(count));
      for(const [i,part] of parts.entries()){
        writeFileSync(prefix+'-'+(i+1)+'.json',JSON.stringify(part)+'\n',{mode:0o600,flag:'wx',flush:true});
      }
    }else{
      const [r,d,l,n,tip,out,...paths]=args;
      const at=paths.indexOf('--');
      assert(mode==='recover'&&/^[1-9][0-9]{0,3}$/.test(n)&&at>0&&at<=16&&paths.length>at+1&&paths.length<=at+17);
      const parts=paths.slice(at+1).map(p=>readRecord(p));
      console.log(JSON.stringify(await fromPieces(r,d,l,+n,tip,paths.slice(0,at),parts,out),null,2));
    }
  }catch(e){
    console.error(e instanceof MissingPiece||e instanceof Missing?e.message:
      'INCOMPLETE. funded.mjs split PREFIX COUNT PROOF ... | recover CHECK DECODE LOCK END TIP OUT BLOCK_DIR ... -- PART ...');
    process.exitCode=1;
  }
}
