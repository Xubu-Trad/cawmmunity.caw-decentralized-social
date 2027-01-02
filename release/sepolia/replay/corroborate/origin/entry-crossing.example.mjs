// Archived regression, real public Sepolia data. Both station labels and their
// receipt times are invented. No custody, attendance or live status inferred.
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {example} from './entry-example.mjs';
import {choices,reopen} from './crossing/replay.mjs';
import {audit,fingerprint} from './entry-crossing.mjs';
import {hash,encode} from './collect.mjs';

const local=file=>fileURLToPath(new URL(file,import.meta.url));
// The same prior selection as rotation-example.sh, not a new trust anchor.
const past=[
  'earlier',
  local('corroboration/other-holder.json'),
  '0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81',
  '1797824934',
  local('holder-check/short-path.json'),
  'a6b5b98830606aa4eb86fc995d55e61da8c2f8b87ccf4b0edacc104a804dd1ae',
  local('holder-check/earlier-store.json'),
  '520a5bddcac41b9e5ad4b3bb4da2cff91e4a7abf287302c4992b458115b31621',
  'later',
  local('reopened/fourteen'),
  'dfac365c617c4b3e6ae7d397a3373bb9db71d6da30a93d4db3137af49cc9c54d',
  'gap',
  local('reopened/fifteen'),
  '25c9961c85753a58d4c8d7c46c01d019ef48712d2e66123a66d178de68baf8a8',
  '5dabce72f1e63277cd3edf050f35a9ad3b36d23f94f4339dc367d541d6da86c7',
  local('reopened/sixteen'),
  '3b6457c25fb0e56f1d2f0a0645bb8bf48b3149404bbc37e05e4331eb8810df4e',
  'dfe9903afd41f6aea7a794d5bc2b877dbca153ea48e10b76237a5fc77be474e0',
  local('rotation-five/seventeen'),
  'c58ff796261e06e405daad490ebab01d14bfac97e2d21126de2dd8aa5b89ba2f',
  'f0ac20507313d68f27ac390ca5cb3a4430ebbe78d07fc4f80c312808d0a3c3cc',
  local('rotation-five/eighteen'),
  'fdafeea9b3e5ae53874ebc9591c01133a781f3c801d5cbdffaa8fb3561be79a9',
  '7b8e9a4aec7ec9eeb20b57cb4c64e47b480652be6989246542771d64b67e2abb',
  'until',
  '11880544',
  '0xfe42cd84e74b49c4b98b94f3177506cf3b2dbd075c67aa2d264125ed778b1317',
];

export async function withExample(run){
  const {policy,a,b,lock,proof,error}=await example(...['origin','header','follow'].map(name=>
    JSON.parse(readFileSync(local('rotation-five/earlier/'+name+'.json'),'utf8'))));
  const dir=mkdtempSync(join(tmpdir(),'caw-entry-'));
  const files=[];
  const keep=bytes=>{
    const file=join(dir,String(files.length)+'.json');
    writeFileSync(file,bytes,{flag:'wx',mode:0o600});
    files.push(file);
    return file;
  };
  try{
    const packets=[policy,a,b,lock,proof].map(encode);
    const pins=packets.map(hash);
    const mark=fingerprint(error,pins);
    const early=packets.flatMap((bytes,i)=>[keep(bytes),pins[i]]);
    const extension=['pair','1798348778',local('rotation-five/eighteen/checkpoint/pki/link.json'),
      'c24f837553f3460d0deafab36f48ddd14585e41e9c57cabf16b34fabe3851637',
      local('outside-return/first.json'),local('outside-return/first-start.json'),
      '8d9733048c3248431e7340d0b7ba0288f3053c85c3397e6e06640737638ada90',
      ...choices,...reopen().map(keep)];
    const args=['historical',String(error),mark,String(proof.frame.at+60),...early,'--',...past,'--',...extension];
    return await run({args,early,extension,mark,keep,proof,lock,policy,pins});
  }finally{
    for(const file of files)unlinkSync(file);
    rmdirSync(dir);
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,2);
  const report=await withExample(({args})=>audit(args));
  assert.equal(report.scope,'HISTORICAL_ONLY');
  assert.equal(report.originPolicy,'example');
  console.log(JSON.stringify(report,null,2));
}
