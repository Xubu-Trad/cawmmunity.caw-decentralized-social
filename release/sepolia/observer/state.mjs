import {inspectEthereumStateProof,inspectTrieProof} from '../../../reference/ethereum-state-proof.mjs';
import {keccak256Hex} from '../../../reference/keccak256.mjs';
import {openStore} from './checkpoint-store.mjs';

export const word=n=>'0x'+BigInt(n).toString(16).padStart(64,'0');
export function currentTip(path,root) {
  const now=Math.floor(Date.now()/1000);
  const db=openStore(path,root,now);
  try {
    const tip=db.tip;
    if(!tip || now-(1655733600+12*tip.finalizedSlot)>3600 || now-tip.executionTime>7200)
      throw Error('Refresh the verified checkpoint before reading state');
    return tip;
  } finally { db.close(); }
}

// Anvil 1.5.1 retains some explicit zero leaves. Only the local test harness
// sets this flag. Verify every such path under the authenticated storage root.
function inspectLocal(proof,request) {
  const strict=[],zeros=[];
  if(proof.storageProof.length!==request.storageKeys.length) throw Error('Proof count');
  for(const entry of proof.storageProof) {
    const key=word(entry.key);
    if(!request.storageKeys.includes(key) || [...strict,...zeros].some(e=>word(e.key)===key))
      throw Error('Unexpected or duplicate slot');
    if(entry.value==='0x0' && inspectTrieProof(proof.storageHash,keccak256Hex(key),entry.proof).value==='0x80')
      zeros.push({key,value:'0x0'});
    else strict.push(entry);
  }
  const checked=inspectEthereumStateProof({...proof,storageProof:strict},
    {...request,storageKeys:strict.map(e=>word(e.key))});
  return {...checked,storage:[...checked.storage,...zeros]};
}

export async function proveSlots(tip,rpc,address,codeHash,keys) {
  const values=new Map();
  const list=[...new Set(keys)];
  if(!list.length) throw Error('Missing storage keys');
  for(let i=0;i<list.length;i+=8) {
    const storageKeys=list.slice(i,i+8);
    const proof=await rpc('eth_getProof',[address,storageKeys,{blockHash:tip.executionHash,requireCanonical:true}]);
    const inspect=tip.localAnvil===true ? inspectLocal : inspectEthereumStateProof;
    const result=inspect(proof,{stateRoot:tip.stateRoot,address,storageKeys});
    if(!result.accountExists || result.codeHash!==codeHash) throw Error('Unrecognized contract at checkpoint');
    for(const entry of result.storage) values.set(entry.key,BigInt(entry.value));
  }
  return key=>{
    if(!values.has(key)) throw Error('Unproved word');
    return values.get(key);
  };
}

// Sepolia's deployed EIP-4788 contract exercises a known pair of nonzero
// storage slots without inventing a public CAW address.
export async function beaconState(tip,rpc) {
  const i=tip.executionTime%8191;
  const keys=[word(i),word(i+8191)];
  const get=await proveSlots(tip,rpc,'0x000f3df6d732807ef1319fb7b8bb8522d0beac02',
    '0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c',keys);
  if(get(keys[0])!==BigInt(tip.executionTime) || word(get(keys[1]))!==tip.parentBeaconBlockRoot)
    throw Error('Beacon contract disagrees with execution header');
  return {block:tip.executionBlock,hash:tip.executionHash,stateRoot:tip.stateRoot,
    timestamp:tip.executionTime,parentBeaconBlockRoot:tip.parentBeaconBlockRoot,
    beaconStorageVerified:true,publicCawDeploymentVerified:false};
}
