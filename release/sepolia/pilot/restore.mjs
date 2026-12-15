// Offline replay of historical *public* data, not an endorsement or a
// source of a fresh weak-subjectivity decision. No network or wallet.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {snapshot} from '../replay/independent/acquire.mjs';
import {sha,need,address,paid} from './roots.mjs';
import {verifyFunding} from './funding.mjs';
import {preflight,evaluate} from './preflight.mjs';
import {projection} from './plan.mjs';
import {extend} from './history.mjs';

const fixed=[
  ['first','c6b6ed1db7a6b0076ac576c369d14dba54f0f34f7726ffd2c005bc8cc30da5e6',
   '70abf71d45a94c9503e7bb0804cc59454e18f2cd6bf91c7692639fb0b4fd0eb7',
   '11796704','0x0e76d28b81a2976021ad1d49589039e04c1b75a040ef56be923fe7b93c4c966b',
   '0x2935fa9e1a67d7f4243388f39095ba6a4ce1999dfebaeb50d63bf09d213a212b'],
  ['second','d21e744f721cb01539529b9c06062a207ea03775b4e2eb72c4c5fe2164fab8ca',
   '8c58405eddbd937a23f4e5ad1f13b72149876ea78e4dc343c5a9a83b663ffcd8',
   '11796768','0xb09cd9a0625e4708197d0c1ee0e0c8a6166e2d6de9cc556b606c920094789a5a',
   '0xcaf6a41a7ca5c1d58740bb73e786cac00fb435eb8a742e66b5adef25a0b8eff1'],
  ['third','de81a350ac8ca20c845c23c2b7c3f08b84710c5f2594128f04faf251abb45af8',
   'c69663160496fd46eaf5a20db22d333e71aa8c7bd98f2b1d4400be731061bdde',
   '11797056','0x155d5db86e0ae454b8d132e326ca7b33fa9bd642e13f1dfe6ea24a225000cec9',
   '0x910936fc99f69c3d77de41371aad4341b8d93cad5ce01e5c9b10ea775c3d63c9']
];
const files=[
  "record/prior.json",
  "record/first.json",
  "record/bundle.json",
  "record/sources/head/link.json",
  "record/sources/head/receipt.json",
  "record/sources/head/checkpoint.json",
  "record/sources/head/bridge/link.json",
  "record/sources/head/bridge/finality.json",
  "record/sources/source.json",
  "record/sources/policy.json",
  "proof/block.json",
  "proof/receipts.json",
  "proof/proof.json"
];
function open(name,pin){
  const path=fileURLToPath(new URL('snapshots/'+name+'.gz',import.meta.url));
  const input=snapshot(path,524288);
  need(sha(input)===pin,'compressed snapshot');
  return JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(gunzipSync(input,{maxOutputLength:2097152})));
}
function extract(path,name,pin,entries=files){
  const bytes=open(name,pin);
  assert.deepEqual(Object.keys(bytes),entries);
  for(const folder of ['','proof','record','record/sources','record/sources/head','record/sources/head/bridge'])
    mkdirSync(join(path,folder),{mode:0o700});
  for(const file of entries)writeFileSync(join(path,file),bytes[file],{flag:'wx',mode:0o600});
}

const addressPin='fc10d6fbf710381ce317df9b4af705e7a49cba7c38c9bf3a76aa4eb02b9ee6ae';
export function addressSample(){
  const saved=open('addresses',addressPin);
  return JSON.parse(saved['proof/balance.json']);
}
export function secondSample(){
  const data=open('tenderly','3d734affbe73266b75c43f9a31cb36660eb3ca23091f750624f7e4b232011f34');
  need(sha(Buffer.from(JSON.stringify(data)+'\n'))==='a1a85963adacbd2f68b1f0050dc14048be5e4af50214acc0dd295bf318c1ed34',
    'second snapshot');
  return data;
}
export async function verifyAddresses(periods,dir){
  extract(dir,'addresses',addressPin,[...files.slice(0,10),'proof/balance.json']);
  const result=await preflight({dir:join(dir,'record'),periods,
    digest:'74a4713ddc3572c85aa0abfbd1520a50c55cddf27ccffd16c46a632222034712',slot:'11797280',
    root:'0xe6ed57a67cf7a8ee880a098fcb667a76f2ad279203b015bfca6ee61c1eefe8d3',
    file:join(dir,'proof/balance.json')});
  assert.deepEqual(result,JSON.parse(readFileSync(new URL('./results/preflight.json',import.meta.url))));
  // Independently acquired JSON, same anchored state. Matching proof nodes
  // do not establish independent operation. Repeat both account decoders.
  const other=secondSample();
  assert.deepEqual(other,addressSample());
  const compared=evaluate({...result,number:result.block},other);
  for(const [k,v] of Object.entries(compared))assert.deepEqual(result[k],v);
  return result;
}
// A later check uses the same period history but its own anchor and two
// separately collected input encodings. Verify the original bytes of each.
export async function recheck(periods,dir){
  const ids=['panda','tenderly'];
  extract(dir,'recheck','ec8381d3ad2fefb238620f3b1be7ebc458155ed9080807b623bd2838b309226d',
    [...files.slice(0,10),...ids.map(id=>'proof/'+id+'.json')]);
  const expected=JSON.parse(readFileSync(new URL('./results/recheck.json',import.meta.url)));
  const hashes=['2623de46f0a70c7f5165fea627994e8a43680f2f6a8a6fbfe10b73abcc7420fa',
    'dfdcedbed606fd6836903dacd634cb20361b8698c683f8cbd3e60f112ca030f7'];
  let first;
  for(const [i,id] of ids.entries()){
    const file=join(dir,'proof',id+'.json');
    const actual=snapshot(file,262144);
    assert.equal(sha(actual),hashes[i]);
    const account=await preflight({file,dir:join(dir,'record'),periods,
      slot:'11797568',root:'0x6856125e4f058be0f31bc82803f74618af367e893e28d723da62961343d5e0d4',
      digest:'064c88f53ba121c5f65126eb594f572fac8bf57b431490ea04d42cc646610033'});
    if(i===0){
      assert.deepEqual(account,expected);
      first=actual;
    }else{
      assert.deepEqual(JSON.parse(actual),JSON.parse(first));
      assert.deepEqual(account,{...expected,evidenceSha256:hashes[i]});
    }
  }
  return expected;
}

export async function restore(inputs,work){
  mkdirSync(work,{mode:0o700});
  const periods=join(work,'history');
  const history=await extend(inputs,periods,1440,async url=>{
    need(url.endsWith('updates?start_period=1439&count=1'),'unexpected batch');
    return open('period1439','7efab3d1c359f96e0d27c2eac7af67e3e144b956fb511f3592dc788ecd0aadfd');
  });
  need(history.indexSha256==='cd0eb02bff4c545936db044cbb76f799b26bf21de9f094b6c9a8455cec488e16','committee index');
  const reports=[];
  for(const [name,fileSha,digest,slot,root,hash] of fixed){
    const base=join(work,name);
    extract(base,name,fileSha);
    const x=await verifyFunding({dir:join(base,'record'),periods,digest,slot,root,proof:join(base,'proof')});
    need(x.hash===hash&&x.address===address&&x.final.wei===String(paid)&&x.final.nonce==='0'&&
      x.checkpoint.rotations===338&&x.funding.receipts===162,'historical control changed');
    reports.push(x);
  }
  for(let i=1;i<reports.length;i++){
    const earlier=reports[i-1],later=reports[i];
    for(const k of ['funding','before','after','final'])assert.deepEqual(earlier[k],later[k]);
    need(later.block>earlier.block && later.checkpoint.slot>earlier.checkpoint.slot &&
      later.checkpoint.observedAt>earlier.checkpoint.observedAt,'record order');
  }
  return {result:'PASS_WITHIN_SCOPE',scope:'HISTORICAL_PUBLIC_FUNDING_ONLY',reports,
    commonBeforeAndAfterSource:true,historyIndex:history.indexSha256,
    possibleAddressesIfNonceRemainedZero:projection(0),currentBalance:false,
    backupChecked:false,independentOperatorProven:false,approvedWei:'0',broadcastEnabled:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [inputs,dir,...rest]=process.argv.slice(2);
  if(inputs==='--recheck' && dir && rest.length===1){
    console.log(JSON.stringify(await recheck(resolve(dir),resolve(rest[0])),null,2));
  } else if(inputs==='--addresses' && dir && rest.length===1){
    console.log(JSON.stringify(await verifyAddresses(resolve(dir),resolve(rest[0])),null,2));
  } else {
    need(inputs&&dir&&!rest.length,'expected pinned input directory and new output directory');
    console.log(JSON.stringify(await restore(resolve(inputs),resolve(dir)),null,2));
  }
}
