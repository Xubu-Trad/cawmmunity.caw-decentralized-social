// A candidate donor may contribute storage paths. The account proof always
// comes from the target block. Both blocks' roots must be selected separately.
import assert from 'node:assert/strict';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {checkBatch} from './read.mjs';

export function restore(target,targetRoot,source,sourceRoot,program,keys){
  assert.notEqual(targetRoot,sourceRoot,'use two different observations');
  assert(Array.isArray(target.storageProof)&&target.storageProof.length===0,'target must be account only');
  const fact=inspectEthereumStateProof(target,{stateRoot:targetRoot,address:program.address,storageKeys:[]});
  assert(fact.accountExists&&fact.codeHash===program.code,'target program');
  checkBatch(source,program,sourceRoot,keys);
  assert.equal(target.storageHash,source.storageHash,'storage commitment changed');
  const restored={...target,storageProof:source.storageProof};
  checkBatch(restored,program,targetRoot,keys);
  return restored;
}
