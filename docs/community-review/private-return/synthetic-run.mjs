// No real archive input. The source path must be the pinned test reader.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {readdirSync} from 'node:fs';
import {fictional} from './replay-example.mjs';
assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
assert.equal(process.argv.length,3);
const root=resolve(process.argv[2]);
const frames=[];
for(const key of ['a','b']){
  const {inputs}=await fictional(root,key);
  for(const value of [inputs.card,...inputs.ordinary.slice(1,4)]){
    const n=Buffer.alloc(4);
    n.writeUInt32BE(value.length);
    frames.push(n,value);
  }
}
const r=spawnSync('python3',['-I','-B',join(import.meta.dirname,'test_second_ledger.py'),'--invented',root],
  {input:Buffer.concat(frames),encoding:'utf8',timeout:60000});
if(r.status!==0){
  // Fixed fixture failure locations only. No caller-supplied files.
  console.error('Fictional comparison failed',r.stderr.match(/line [0-9]+, in [a-z_]+/g));
  process.exitCode=2;
}else{
  assert.match(r.stdout,/^Fictional only\. \d+ changed scalar comparisons and \d+ receipt changes refused\. Three ledger disagreements refused. Both untouched inputs reopened\.\n$/);
  process.stdout.write(r.stdout);
}
