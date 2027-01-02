// A light-client proof authenticates a finalized checkpoint (epoch and
// root). A matching root alone does not say which epoch was proved.
import assert from 'node:assert/strict';
import {fields,tree} from '../../../beacon/header.mjs';
import {beacon} from '../collect.mjs';
import {boundary,uint} from '../common-window.mjs';

export function bindEpoch(point,update){
  const {slot,root}=point;
  assert(boundary(slot)&&beacon(root),'occupied outside point required');
  const {finalized_header:h,finality_branch:branch}=update.data;
  assert(update.version==='gloas'&&h.beacon.slot===String(slot)&&tree(h.beacon)===root,
    'different finalized header');
  // Gloas FINALIZED_ROOT_GINDEX ends in a right child. Its first
  // sibling is the SSZ uint64 epoch, padded to a 32-byte chunk.
  const epoch=Buffer.alloc(32);
  epoch.writeBigUInt64LE(BigInt(slot/32));
  assert(Array.isArray(branch)&&branch.length===9&&branch[0]==='0x'+epoch.toString('hex'),
    'different finalized epoch');
  // The caller MUST verify the complete Merkle branch and committee
  // signature. An epoch comparison by itself authenticates nothing.
}

export function bindOutside(terminal,packets){
  assert(uint(terminal.observedAt)&&Array.isArray(packets)&&packets.length===2);
  for(const p of packets){
    assert(uint(p.began)&&p.began>terminal.observedAt+30,'observation overlaps proof');
    bindEpoch(terminal,p.update);
    assert(fields(p.tip,'version data')&&tree(p.tip.data.header.beacon)===terminal.root,
      'different terminal bootstrap');
  }
}
