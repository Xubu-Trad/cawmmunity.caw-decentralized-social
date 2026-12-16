// All pins are local inputs. A node offering proofs cannot nominate the header.
// This historical comparison has no effect on the funded CAW reader.
import assert from 'node:assert/strict';
import {keccak256Hex as digest} from '../../../../reference/keccak256.mjs';

export const l1 = Object.freeze({
  chain:11155111, height:12351158, timestamp:1797446100,
  hash:'0x704e05ead4112ad3cdbcc42c33c677962fa7d85e09c81af6cd5495b3b88d780a',
  root:'0xabcfd2fb9973cf17627807f14f676375c96ff4703ef3b655a25144d0fd8e9da2'
});
export const l2 = Object.freeze({
  chain:84532, height:72698795, timestamp:1797461627,
  hash:'0xbb06702dc83ddf5851640f0f489f48c92b38484006b50c2d39346398d0121ce8',
  root:'0x64bc327610a6ce24afb38b9a1d7a9029348b5786722fb12d08816b0e60f79267'
});
export const profile=Object.freeze({
  address:'0x3ba577936ff6cfe07dc2d00e6669436c6dace319',
  code:'0x661423eb0069d803e5461af53ea11812ced5486cb627b9e92401ccfdc8010ad8'
});
export const ethereumLedger=Object.freeze({
  address:'0x617ef7b3ced96d277693c530da3ea410de92df72',
  code:'0x3bd46cba440767b71a349b2384d092fe86960926afd7134caf9ff8bf284e774e'
});
export const baseLedger=Object.freeze({
  address:'0x93593a023629eb84b389770d76a81c5f982f02a9',
  code:'0x24788d05c5212f57a08f2b9857eeb715db5bc27d0e447a5c7df7ac48d70f28ba'
});

export function word(n){
  const x=BigInt(n);
  assert(x>=0n && x<1n<<256n);
  return '0x'+x.toString(16).padStart(64,'0');
}
export const mapping=(id,slot)=>digest(word(id)+word(slot).slice(2));
export const ids=Object.freeze(Array.from({length:77},(_,i)=>i+1));
const start=BigInt(digest(word(15)));
export const names=id=>word(start+BigInt(id-1));
export const profileKeys=[word(8),word(15),...ids.flatMap(id=>[mapping(id,2),names(id)])];
export const l1Keys=[word(13),word(14),...ids.map(id=>mapping(id,12))];
export const l2Keys=[word(13),word(14),...ids.flatMap(id=>[6,7,12].map(slot=>mapping(id,slot)))];
