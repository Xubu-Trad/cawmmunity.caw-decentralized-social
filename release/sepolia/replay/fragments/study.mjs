// Both original response sets remain untouched. Give the receiver only
// raw encoded fragments, an assumed state root and independent queries.
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';
import {openFragments,MissingPiece} from './store.mjs';

// Runtime sections of the public domain deployment examples in
// https://eips.ethereum.org/EIPS/eip-2935 and https://eips.ethereum.org/EIPS/eip-4788
// (strip the 9-byte initialization prefix). Data only, never invoked.
export const code=[
  "0x3373fffffffffffffffffffffffffffffffffffffffe14604657602036036042575f35600143038111604257611fff81430311604257611fff9006545f5260205ff35b5f5ffd5b5f35611fff60014303065500",
  "0x3373fffffffffffffffffffffffffffffffffffffffe14604d57602036146024575f5ffd5b5f35801560495762001fff810690815414603c575f5ffd5b62001fff01545f5260205ff35b5f5ffd5b62001fff42064281555f359062001fff015500"
];
const size=v=>v.length/2-1;
const bytes=items=>items.reduce((total,v)=>total+size(v),0);
const change=v=>v.slice(0,-2)+(v.endsWith('ab')?'ac':'ab');
const unique=v=>Array.from(new Set(v));
const tally=(o,n)=>{ o[n]=(o[n]??0)+1 };
function check(ok){if(!ok)throw Error('inconsistent observation')}

function paths(w,b){
  const rows=[w.blocks,w.roots,b.roots];
  return rows.flatMap(p=>p.storageProof.map(s=>({
    target:p.address,key:s.key,value:s.value,program:p.codeHash,
    bytes:[...p.accountProof,...s.proof]
  })));
}

function probe(store,root,item){
  const result=store.read(root,item.target,[item.key]);
  const proof=result.proof;
  check(result.exists&&proof.codeHash===item.program&&hash(result.code)===item.program);
  check(proof.storageProof[0].value===item.value);
  check(JSON.stringify(item.bytes)===JSON.stringify([...proof.accountProof,...proof.storageProof[0].proof]));
}
export function study(w,b,root){
  const sources=['publicnode','panda'];
  for(const r of [w,b])check(JSON.stringify(r.sources.map(s=>s.provider))===JSON.stringify(sources));
  const sets=sources.map((_,i)=>paths(w.sources[i],b.sources[i]));
  check(sets[0].length===5&&JSON.stringify(sets[0])===JSON.stringify(sets[1]));
  const results=[];
  for(const [i,rows] of sets.entries()){
    const expanded=rows.flatMap(r=>r.bytes),all=unique(expanded);
    const other=new Map(sets[1-i].flatMap(r=>r.bytes).map(raw=>[hash(raw),raw]));
    // Split by unique encoded bytes. Neither side has a whole opening.
    const halves=[0,1].map(n=>({nodes:all.filter((_,j)=>j%2===n).reverse(),code:[code[n]]}));
    for(const part of halves){
      const alone=openFragments([{nodes:part.nodes,code}]);
      for(const row of rows){
        let missed=false;
        try{probe(alone,root,row)}catch(e){
          if(!(e instanceof MissingPiece&&e.kind==='node'))throw e;
          missed=true;
        }
        check(missed);
      }
    }
    for(const collection of [halves,[...halves].reverse(),[...halves,...halves]]){
      const pool=openFragments(collection);
      check(pool.uniqueNodes===all.length&&pool.uniquePrograms===2);
      for(const item of rows)probe(pool,root,item);
    }
    const dependencyCounts={},codeDependencies={};
    let failedPaths=0,restoredPaths=0;
    for(const removed of all){
      const broken={nodes:all.filter(v=>v!==removed).concat([change(removed)]),code};
      const damaged=openFragments([broken]);
      const repaired=openFragments([broken,{nodes:[other.get(hash(removed))],code:[]}]);
      let count=0;
      for(const item of rows){
        try{
          probe(damaged,root,item);
          check(!item.bytes.includes(removed));
        }catch(e){
          if(!(e instanceof MissingPiece&&e.kind==='node'&&e.hash===hash(removed)))throw e;
          check(item.bytes.includes(removed));
          failedPaths++;
          count++;
          probe(repaired,root,item);
          restoredPaths++;
        }
      }
      tally(dependencyCounts,count);
    }
    for(const program of code){
      for(const replacement of [[],[change(program)]]){
        const bad={nodes:all,code:code.filter(v=>v!==program).concat(replacement)};
        const damaged=openFragments([bad]);
        const repaired=openFragments([bad,{nodes:[],code:[program]}]);
        let count=0;
        for(const item of rows){
          try{
            probe(damaged,root,item);
            check(item.program!==hash(program));
          }catch(e){
            if(!(e instanceof MissingPiece&&e.kind==='code'&&e.hash===hash(program)))throw e;
            check(item.program===hash(program));
            count++;
            probe(repaired,root,item);
          }
        }
        check(count===rows.filter(r=>r.program===hash(program)).length);
        tally(codeDependencies,count);
      }
    }
    const allPresent=openFragments(halves);
    let refused=false;
    try{allPresent.read(change(root),rows[0].target)}catch(e){
      refused=e instanceof MissingPiece&&e.kind==='node'&&e.hash===change(root);
    }
    check(refused);
    results.push({source:sources[i],paths:rows.length,nodeOccurrences:expanded.length,
      uniqueNodes:all.length,expandedBytes:bytes(expanded),uniqueBytes:bytes(all),
      dependencyCounts,failedPaths,restoredPaths,codeDependencies,
      splitSourcePaths:0,combinedPaths:rows.length,duplicateAndReverseOrderMatched:true,
      wrongRootRefused:true});
  }
  return {scope:'SAVED_SEPOLIA_PROOFS_AND_CODE',height:12351158,stateRoot:root,
    programBytes:code.map(size),programHashes:code.map(v=>hash(v)),results,
    trustedRootEstablished:false,independentCustodyEstablished:false,executionPerformed:false,
    fundedRecoveryPerformed:false};
}
