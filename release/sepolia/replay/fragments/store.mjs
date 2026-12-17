// Recover ordinary EIP-1186 data from unordered retained bytes. This locator
// does not certify a claim. Every assembled proof goes through the existing
// strict verifier under an external root, before any account is returned.
import {keccak256Hex as keccak} from '../../../../reference/keccak256.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';

const EMPTY=keccak('0x80'),NO_CODE=keccak('0x');
const hex=n=>typeof n==='string'&&/^0x(?:[a-f0-9]{2})+$/.test(n);
const word=n=>typeof n==='string'&&n.length===66&&hex(n);
const address=n=>typeof n==='string'&&n.length===42&&hex(n);
function requireThat(ok){
  if(!ok)throw Error('invalid recovery data');
}
export class MissingPiece extends Error {
  constructor(kind,hash){
    super('INCOMPLETE '+kind+' '+hash);
    this.kind=kind;
    this.hash=hash;
  }
}

// Locate list elements in bounded canonical RLP. The final proof reader
// performs a second parse and checks inline lengths, paths and all values.
function decode(bytes){
  requireThat(typeof bytes==='string'&&bytes.length<=2050&&hex(bytes));
  const raw=bytes.slice(2);
  const u8=i=>parseInt(raw.slice(i,i+2),16);
  function read(pos,end,depth){
    requireThat(depth<=32&&pos<end);
    const id=u8(pos);
    if(id<128)return [raw.slice(pos,pos+2),pos+2];
    pos+=2;
    const list=id>=192;
    let n=id-(list?192:128);
    if(n>55){
      const length=(n-55)*2;
      requireThat(length<=4&&pos+length<=end&&u8(pos)!==0);
      n=parseInt(raw.slice(pos,pos+length),16);
      requireThat(n>55);
      pos+=length;
    }
    const limit=pos+2*n;
    requireThat(limit<=end);
    if(!list){
      requireThat(n!==1||u8(pos)>=128);
      return [raw.slice(pos,limit),limit];
    }
    const items=[];
    while(pos<limit){
      requireThat(items.length<17);
      const [value,next]=read(pos,limit,depth+1);
      items.push(value);
      pos=next;
    }
    return [items,limit];
  }
  const [out,next]=read(0,raw.length,0);
  requireThat(next===raw.length);
  return out;
}
function quantity(s){
  requireThat(typeof s==='string'&&s.length<=64&&!s.startsWith('00'));
  return s.length?'0x'+BigInt('0x'+s).toString(16):'0x0';
}

function lookup(nodes,root,rawKey){
  const path=keccak(rawKey).slice(2),proof=[];
  if(root===EMPTY)return {value:null,proof};
  let pos=0,ref=root.slice(2);
  for(let step=0;step<65;step++){
    if(typeof ref==='string'){
      if(ref==='')return {value:null,proof};
      const key='0x'+ref;
      requireThat(word(key));
      const node=nodes.get(key);
      if(!node)throw new MissingPiece('node',key);
      proof.push(node);
      ref=decode(node);
    }
    requireThat(Array.isArray(ref));
    if(ref.length===17){
      requireThat(pos<path.length);
      ref=ref[parseInt(path[pos++],16)];
      continue;
    }
    requireThat(ref.length===2&&typeof ref[0]==='string'&&ref[0].length>0);
    const flag=parseInt(ref[0][0],16);
    requireThat(flag<=3&&(flag%2||ref[0][1]==='0'));
    const prefix=ref[0].slice(flag%2?1:2);
    if(!path.startsWith(prefix,pos))return {value:null,proof};
    pos+=prefix.length;
    if(flag>=2){
      requireThat(typeof ref[1]==='string'&&ref[1].length>0);
      return {value:pos===path.length?decode('0x'+ref[1]):null,proof};
    }
    requireThat(prefix.length>0);
    ref=ref[1];
  }
  throw Error('path budget');
}

// Layers of a store can come from unrelated sources. All keys are computed
// from the content. File names and address, position and value labels from
// the source are irrelevant. No lookup causes a network request.
export function openFragments(parts){
  requireThat(Array.isArray(parts)&&parts.length>0&&parts.length<=16);
  const nodes=new Map(),programs=new Map();
  let total=0;
  function add(values,map,max,n){
    requireThat(Array.isArray(values)&&values.length<=n);
    for(const v of values){
      requireThat(typeof v==='string'&&v.length<=2+2*max&&hex(v));
      total+=v.length/2-1;
      requireThat(total<=4*1024*1024);
      const k=keccak(v);
      requireThat(!map.has(k)||map.get(k)===v);
      map.set(k,v);
    }
  }
  for(const part of parts){
    requireThat(part&&Object.keys(part).sort().join(',')==='code,nodes');
    add(part.nodes,nodes,1024,1024);
    add(part.code,programs,65536,64);
  }

  function proofOnly(stateRoot,target,storageKeys=[]){
    requireThat(word(stateRoot)&&address(target)&&Array.isArray(storageKeys)&&storageKeys.length<=16);
    requireThat(storageKeys.every(word)&&new Set(storageKeys).size===storageKeys.length);
    const {value,proof:accountProof}=lookup(nodes,stateRoot,target);
    const proof={address:target,nonce:'0x0',balance:'0x0',storageHash:EMPTY,
      codeHash:NO_CODE,accountProof,storageProof:[]};
    if(value!==null){
      requireThat(Array.isArray(value)&&value.length===4&&value.every(v=>typeof v==='string'));
      proof.nonce=quantity(value[0]);
      proof.balance=quantity(value[1]);
      proof.storageHash='0x'+value[2];
      proof.codeHash='0x'+value[3];
      requireThat(word(proof.storageHash)&&word(proof.codeHash));
    }
    for(const key of storageKeys){
      const entry=lookup(nodes,proof.storageHash,key);
      proof.storageProof.push({key,value:entry.value===null?'0x0':quantity(entry.value),proof:entry.proof});
    }
    const checked=inspectEthereumStateProof(proof,{stateRoot,address:target,storageKeys});
    requireThat(checked.proofVerified===true);
    return {proof,exists:checked.accountExists,codeAvailabilityChecked:false};
  }
  function read(stateRoot,target,storageKeys=[]){
    const {proof,exists}=proofOnly(stateRoot,target,storageKeys);
    let code='0x';
    if(exists&&proof.codeHash!==NO_CODE){
      code=programs.get(proof.codeHash);
      if(!code)throw new MissingPiece('code',proof.codeHash);
      requireThat(keccak(code)===proof.codeHash);
    }
    return {proof,code,exists,codeAvailabilityChecked:true};
  }
  return Object.freeze({read,proofOnly,uniqueNodes:nodes.size,uniquePrograms:programs.size});
}
