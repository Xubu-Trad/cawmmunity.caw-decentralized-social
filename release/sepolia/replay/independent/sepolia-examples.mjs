// Offline: node sepolia-examples.mjs STARTING_ROOT NEW_DIRECTORY
// Use 12332195/finality.json and 12333044/finality.json with acquire.mjs.
// selector-0.json and selector-76.json are local intents for the later block.
// Reproducing these historical non-CAW controls does not authenticate the root.
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {verifyFinality} from '../../observer/finality.mjs';
import {snapshot} from './acquire.mjs';

const read=name=>parseBoundedJson(snapshot(new URL(name,import.meta.url)).toString('utf8'));
const check=value=>{if(!value)throw Error('Invalid examples');};
const [root,dir,...extra]=process.argv.slice(2);

try{
  check(root && dir && !extra.length);
  const previous=read('../../observer/previous-period.json');
  const {transitions}=read('../../observer/rotation.json');
  const earlier=read('../sepolia-tip.json');
  const {at,update,execution,samples}=read('../recovery/sepolia.json');
  const start={bootstrap:previous.bootstrap,transitions:[previous.transition,...transitions]};
  const controls=[
    [12332195,{...start,...earlier},'137a09defb16e239328a3ebdc8452c84f7dcc492799c51896a04bea5b3b9cac4'],
    [12333044,{...start,at,update,execution},'5cafef01adb4976865ed284ee9c55171b0a92e196f09107d50709c4e96af9e3d']
  ];
  const records=controls.map(([block,proof,sha256])=>{
    const bytes=JSON.stringify(proof);
    check(createHash('sha256').update(bytes).digest('hex')===sha256);
    const tip=verifyFinality(root,proof,proof.at);
    check(tip.executionBlock===block && tip.executionHash===proof.execution.hash);
    return {block,bytes,sha256,hash:tip.executionHash,slot:tip.finalizedSlot};
  });
  check(samples.length===2 && samples.every(({request,expected},i)=>
    request.kind==='transaction' && /^0x[0-9a-f]{40}$/.test(request.sender) &&
    /^0x[0-9a-f]{64}$/.test(request.signingHash) && expected.index===[0,76][i] &&
    expected.status===['SUCCESS','REVERTED'][i]));
  const save=(path,data)=>writeFileSync(join(dir,path),data,{mode:0o600,flag:'wx'});
  mkdirSync(dir,{mode:0o700});
  for(const {block,bytes,sha256,hash,slot} of records){
    mkdirSync(join(dir,String(block)),{mode:0o700});
    save(join(String(block),'finality.json'),bytes);
    console.log(JSON.stringify({block,hash,slot,sha256}));
  }
  for(const {request,expected} of samples)save('selector-'+expected.index+'.json',JSON.stringify(request));
}catch{
  console.error('INCOMPLETE. Use sepolia-examples.mjs STARTING_ROOT NEW_DIRECTORY with reviewed fixtures.');
  process.exitCode=1;
}
