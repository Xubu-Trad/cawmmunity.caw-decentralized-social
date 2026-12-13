import {verifySepoliaHeader} from './headers.mjs';
import {verifyFinality} from './finality.mjs';

export function verifyWitnesses(root,slot,child,{beacon,chain,block,finalized},now) {
  if(chain!=='0xaa36a7' || !Number.isSafeInteger(slot) || !Number.isSafeInteger(child) ||
     typeof root!=='string' || !/^0x[0-9a-f]{64}$/.test(root)) throw Error('Sepolia anchor required');
  if(beacon.finalized!==true || beacon.execution_optimistic!==false ||
     beacon.data.canonical!==true || beacon.data.root!==root ||
     beacon.data.header.message.slot!==String(slot)) throw Error('Beacon witness mismatch');
  const tip=verifySepoliaHeader(finalized,{now});
  const witness=verifySepoliaHeader(block,{now,number:child,maxAgeSeconds:3*8192*12});
  // Only accept an adjacent slot. A missing block needs a different anchor.
  if(witness.number>=tip.number || witness.timestamp>=tip.timestamp ||
     witness.timestamp!==1655733600+12*(slot+1) || block.parentBeaconBlockRoot!==root)
    throw Error('Execution witness mismatch');
  return {beacon:'PublicNode',execution:'ethPandaOps',child,hash:witness.hash};
}

export function verifyRotation(root,slot,child,data,now) {
  const corroboration=verifyWitnesses(root,slot,child,data.witnesses,now);
  const proof=verifyFinality(root,data,now);
  if(proof.bootstrapSlot!==slot) throw Error('Wrong bootstrap slot');
  return {...proof,corroboration,independentOperatorsVerified:false};
}
