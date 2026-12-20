// Convert the fixed historical handoff to browser inputs. This script never
// obtains the checkpoint, time, local reader or code from the supplied folder.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {openSync,closeSync,readFileSync,constants,fstatSync,lstatSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {transactionBundle} from '../../browser/build.mjs';
const {encodeRlp,keccak256,toBeHex,concat}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const here=dirname(fileURLToPath(import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const pinned={
  'body/block.json':'386303a8cd7d97366a188a9096ea76196ad4b3cf94f487c951d17a22fe65c9fb',
  'receipts/receipts.json':'a92dc6a6fe4fbd9076ae9967ad80dec8c92005e30a4fa11851c700c4108fff55',
  'point7/checkpoint/witness.json':'d55bbb5e9f03d4678c27318aad4bbc77001e79cbcda36d007d327bd6c0f19fc7',
  'reference-pilot/parent.json':'60182c1b14c55afe4d4a916520c72518d3bfcb0f41a8490ba27611e28433e2d7'
};
function fixed(folder,name){
  assert(Object.hasOwn(pinned,name));
  let file=resolve(folder);
  for(const part of name.split('/')){
    assert(lstatSync(file).isDirectory(),'unexpected input directory');
    file=join(file,part);
  }
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=fstatSync(fd);
    assert(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=1048576,'unexpected file');
    const b=readFileSync(fd);
    assert.equal(sha(b),pinned[name],'historical input mismatch');
    return JSON.parse(b);
  }finally{closeSync(fd);}
}
const n=x=>BigInt(x)===0n?'0x':toBeHex(BigInt(x));
// Encode the consensus envelope only. No sidecar, signatures created or RPC
// extensions. The older 105-transaction browser fixture had no type 1 entry.
export function envelope(t){
  const type=Number(t.type);
  assert([0,1,2,3].includes(type)&&t.type==='0x'+type,'unsupported sample type');
  assert.equal(t.chainId,'0xaa36a7');
  const rest=[n(t.gas),t.to??'0x',n(t.value),t.input];
  if(!type)return encodeRlp([n(t.nonce),n(t.gasPrice),...rest,n(t.v),n(t.r),n(t.s)]);
  const gas=type===1?[n(t.gasPrice)]:[n(t.maxPriorityFeePerGas),n(t.maxFeePerGas)];
  const fields=[n(t.chainId),n(t.nonce),...gas,...rest,t.accessList.map(a=>[a.address,a.storageKeys])];
  if(type===3)fields.push(n(t.maxFeePerBlobGas),t.blobVersionedHashes);
  const parity=t.yParity??t.v;
  assert(['0x0','0x1'].includes(parity)&&parity===t.v,'signature metadata');
  return concat([toBeHex(type),encodeRlp([...fields,n(parity),n(t.r),n(t.s)])]);
}
export function prepare(folder){
  const b=fixed(folder,'body/block.json');
  const rows=fixed(folder,'receipts/receipts.json');
  const w=fixed(folder,'point7/checkpoint/witness.json');
  const parent=fixed(here,'reference-pilot/parent.json');
  assert(b.number==='0xbcceaa'&&b.hash===w.execution.hash&&parent.hash===b.parentHash);
  assert(rows.length===152&&b.transactions.length===rows.length&&w.steps.length===0);
  const hashes=b.transactions.map(t=>t.hash);
  const txs=b.transactions.map((t,i)=>{
    const raw=envelope(t);
    assert.equal(keccak256(raw),t.hash,'transaction bytes at '+i);
    assert.equal(rows[i].transactionHash,t.hash,'receipt placement');
    return raw;
  });
  return {block:{...b,transactions:hashes},parent,txs,rows,
    proof:{bootstrap:w.start,transitions:w.steps,execution:w.execution,update:w.tip}};
}
export async function kit(folder,destination){
  const record=Buffer.from(JSON.stringify(prepare(folder))+'\n');
  const code=await transactionBundle(false);
  const verifier=sha(code);
  assert.equal(verifier,'e48f984c46277843261008747bc6c1e8dca25893c5c51093291e87033d30674f','verify reviewed browser build');
  const target=resolve(destination);
  assert(!target.startsWith(resolve(folder)+'/')&&target!==resolve(folder),'use a separate output folder');
  mkdirSync(target,{mode:0o700});
  for(const [name,data] of [['public.mjs',code],['historical.json',record]])
    writeFileSync(join(target,name),data,{mode:0o600,flag:'wx',flush:true});
  return {scope:'HISTORICAL_INPUTS_ONLY',browserSha256:verifier,dataSha256:sha(record),transactions:152,
    finalityChecked:false,independentTrust:false,signingEnabled:false,deploymentEnabled:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  assert.equal(process.argv.length,4,'browser-kit.mjs EXTRACTED_INPUTS NEW_OUTPUT');
  console.log(JSON.stringify(await kit(process.argv[2],process.argv[3]),null,2));
}
