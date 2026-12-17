// Translate only the missing parent requests produced by the existing planner.
// A proof can be restored before the program. The final planner still requires
// complete, hash-matched programs AND the required deletion siblings.
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';
import {openFragments,MissingPiece} from './store.mjs';

function requireThat(x){if(!x)throw Error('unexpected record')}
const word=h=>typeof h==='string'&&/^0x[0-9a-f]{64}$/.test(h);

export function resolveRequests(pool,parent,requests,save){
  requireThat(word(parent.hash)&&word(parent.stateRoot));
  requireThat(Array.isArray(requests)&&requests.length<=1100);
  const failed=new Map(),names=new Set();
  let written=0;
  for(const request of requests){
    const {name,method,params}=request;
    requireThat(typeof name==='string'&&!names.has(name)&&Array.isArray(params));
    names.add(name);
    const selector=params.at(-1);
    requireThat(selector?.blockHash===parent.hash&&selector.requireCanonical===true);
    let value;
    try{
      if(method==='eth_getProof'){
        const [address,keys]=params;
        requireThat(params.length===3&&Array.isArray(keys)&&keys.length<=8);
        const entry=pool.proofOnly(parent.stateRoot,address,keys);
        value=entry.proof;
        if(name.startsWith('sibling-')){
          requireThat(keys.length===1);
          const child=name.slice(8,-5);
          requireThat(word(child)&&name==='sibling-'+child+'.json');
          requireThat(value.storageProof[0].proof.filter(n=>hash(n)===child).length===1);
        }else requireThat(/^proof-[0-9]{1,3}-[0-9]{1,3}\.json$/.test(name));
      }else{
        requireThat(method==='eth_getCode'&&params.length===2);
        const item=pool.read(parent.stateRoot,params[0]);
        requireThat(item.exists&&item.code!=='0x'&&name==='code-'+item.proof.codeHash+'.json');
        value=item.code;
      }
    }catch(e){
      if(!(e instanceof MissingPiece))throw e;
      const k=e.kind+'-'+e.hash;
      const row=failed.get(k)??{kind:e.kind,hash:e.hash,firstFile:name,blocked:0};
      row.blocked++;
      failed.set(k,row);
      continue;
    }
    save(name,value);
    written++;
  }
  return {written,unresolved:requests.length-written,
    missing:[...failed.values()].sort((a,b)=>b.blocked-a.blocked||a.firstFile.localeCompare(b.firstFile,'en'))};
}

// Export untrusted pieces, never an externally supplied account, program ID
// or claim. Split only for transport. The receiver reconstructs all names,
// code hashes and required proofs from the pinned target and its parent.
export function packRaw(records){
  const nodes=new Set(),code=new Set();
  let total=0,occurrences=0,files=0;
  function add(x,store,max){
    requireThat(typeof x==='string'&&x.length<=2*max+2&&/^0x(?:[a-f0-9]{2})+$/.test(x));
    requireThat(++occurrences<=65536);
    if(!store.has(x))total+=x.length/2-1;
    requireThat(total<=4*1024*1024);
    store.add(x);
  }
  function addProof(proof){
    requireThat(Array.isArray(proof)&&proof.length<=65);
    for(const x of proof)add(x,nodes,1024);
  }
  for(const r of records){
    requireThat(++files<=1100);
    if(typeof r==='string')add(r,code,65536);
    else{
      requireThat(r&&Array.isArray(r.storageProof)&&r.storageProof.length<=16);
      addProof(r.accountProof);
      for(const item of r.storageProof)addProof(item.proof);
    }
  }
  requireThat(nodes.size+code.size>0);
  const parts=[];
  let current,bytes;
  for(const [key,items] of [['nodes',nodes],['code',code]]){
    const bound=key==='nodes'?1024:64;
    for(const raw of [...items].sort()){
      if(!current||current[key].length>=bound||bytes+raw.length+3>1000000){
        requireThat(parts.length<16);
        current={nodes:[],code:[]};
        parts.push(current);
        bytes=36;
      }
      current[key].push(raw);
      bytes+=raw.length+3;
    }
  }
  openFragments(parts);
  return parts;
}
