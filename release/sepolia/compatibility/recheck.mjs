// Re-read block 12342872 by hash. This is an account proof under a
// supplied historical header. Initial trust and operator control stay open.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readAccount,publicReader} from '../pilot/funding.mjs';
import {address} from '../pilot/roots.mjs';
import {projection} from '../pilot/plan.mjs';
import {verifySepoliaHeader} from '../observer/headers.mjs';
import {snapshot} from '../replay/independent/acquire.mjs';
import {decode} from '../replay/independent/anchor.mjs';
import {headerPin} from './historical.mjs';

const number=12342872;
const addresses=[address,...Object.values(projection(0))].map(v=>v.toLowerCase());
const headerAt=header=>{
  const now=Math.floor(Date.now()/1000);
  const h=verifySepoliaHeader(header,{hash:headerPin,number,now,maxAgeSeconds:now,maxFutureSeconds:0});
  assert.equal(h.stateRoot,'0xc900f05d4f0d51d1ce09f40b3fadb8e9b4052f5c848d0c29c56acd5fd48f88b0');
  assert.equal(h.profile,'amsterdam-23');
  return h;
};
function compare(h,p,i){
  const checked=readAccount(h.stateRoot,p,addresses[i]);
  assert.equal(checked.exists,i===0,'unexpected account status');
  if(i===0){
    assert.equal(checked.wei,'2500000000000000000');
    assert.equal(checked.nonce,'0');
    assert.equal(checked.codeHash,'0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  }
}
export function check(record){
  assert.deepEqual(Object.keys(record).sort(),['header','proofs']);
  const h=headerAt(record.header);
  assert(Array.isArray(record.proofs)&&record.proofs.length===4);
  for(let i=0;i<4;i++)compare(h,record.proofs[i],i);
  return {scope:'RECORDED_HEADER_AND_ACCOUNTS',number,hash:headerPin,stateRoot:h.stateRoot,
    proofCount:4,absent:3,initialTrustEstablished:false,independentCustody:false,
    currentBalanceEstablished:false,approvedWei:'0',signingEnabled:false};
}

async function run(args){
  const [mode,file,provider,...extra]=args;
  assert(file&&!extra.length);
  if(mode==='verify'&&!provider)return check(decode(snapshot(file,262144)));
  assert(mode==='--online'&&['panda','tenderly','publicnode'].includes(provider));
  const read=publicReader(provider);
  assert.equal(await read('eth_chainId',[]),'0xaa36a7');
  const {transactions,withdrawals,uncles,size,totalDifficulty,...header}=
    await read('eth_getBlockByHash',[headerPin,false]);
  const h=headerAt(header);
  const proofs=[];
  for(const [i,a] of addresses.entries()){
    const p=await read('eth_getProof',[a,[],{blockHash:headerPin,requireCanonical:true}]);
    compare(h,p,i);
    proofs.push(p);
  }
  const data=JSON.stringify({header,proofs})+'\n';
  assert(Buffer.byteLength(data)<=262144);
  const report=check(decode(Buffer.from(data)));
  writeFileSync(file,data,{flag:'wx',mode:0o600});
  return report;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(err=>{
    console.error('INCOMPLETE. '+String(err.message).split('\n')[0].slice(0,130));
    process.exitCode=1;
  });
}
