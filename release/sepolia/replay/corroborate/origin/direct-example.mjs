// No private inputs. Only the public example selected at 5a66cf5e6c.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {hash} from './collect.mjs';
import {checkStart} from './direct-finality.mjs';
import {decode} from '../../independent/anchor.mjs';
import {earlier} from './common-example.mjs';

const read=(name,pin)=>{
  const data=readFileSync(new URL('direct-example/'+name+'.json',import.meta.url));
  assert.equal(hash(data),pin);
  return decode(data);
};
export async function initial(){
  const mark=1798751302,selection=read('selection','27c3cd3e6cc80b5e2c3a93ab49a885abe23b8e87d227bef12be4eb32080b32b7');
  const {first:prior,rotations}=await earlier();
  const {early,referencePin,reference:recent}=selection;
  assert.deepEqual(selection.prior,prior.policy.prior);
  const policy={...prior.policy,recent,referencePin};
  const reference=read('reference',referencePin);
  const first=read('publicnode-early',early[0]),second=read('lodestar-early',early[1]);
  assert(Math.max(first.end,second.end)<=selection.stored&&selection.stored<=mark);
  return {policy,older:prior.older,reference,mark,first,second,rotations};
}
export async function startExample(mode){
  const observation=await initial();
  const verified=checkStart({...observation,mode});
  return {...verified,previousTransitions:observation.rotations,
    totalTransitions:observation.rotations+verified.priorRotations};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert(process.argv.length===3);
  console.log(JSON.stringify(await startExample(process.argv[2])));
}
