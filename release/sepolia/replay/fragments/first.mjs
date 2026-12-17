// One known access-list address at each historical parent. The provider
// supplies the proof only. An offline reader re-derives the query and anchor.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {read} from '../../observer/transport.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';
import {readBytes,readRecord,pathOf} from '../block-range/parts/capture.mjs';
import {openFragments,MissingPiece} from './store.mjs';
import {select} from './fill.mjs';

const origins=new Map([
  ['panda','https://rpc.sepolia.ethpandaops.io'],
  ['thirdweb','https://sepolia.rpc.thirdweb.com']
]);
const precompile='0x'+'0'.repeat(39)+'1';
// Child pins from portable-inputs/ancestry.mjs. Reproduce under a stated
// historical hash. The sample neither selects nor authenticates that hash.
const pins=new Map([
  [12332195,'0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5'],
  [12333044,'0xb15385f8e82e943ef3bc0d79d754b78daf1d172f109715ff2a5bbf43565c17c4']
]);

export function anchor(number,child,parent){
  const hash=pins.get(number);
  assert(hash);
  const now=Math.floor(Date.now()/1000);
  const clock={now,maxAgeSeconds:now,maxFutureSeconds:0};
  const tip=verifySepoliaHeader(child,{...clock,number,hash});
  const before=verifySepoliaHeader(parent,{...clock,number:number-1,hash:tip.parentHash});
  return {address:precompile,storageKeys:[],stateRoot:before.stateRoot,
    selector:{blockHash:tip.parentHash,requireCanonical:true}};
}

export function sample(number){
  assert(pins.has(number));
  const data=readRecord(fileURLToPath(new URL('./first/'+number+'.json',import.meta.url)),16384);
  const target=anchor(number,data.child,data.parent);
  const part={nodes:data.nodes,code:[]};
  const {proof}=openFragments([part]).proofOnly(target.stateRoot,target.address);
  assert.deepEqual(proof.accountProof,part.nodes);
  return {target,part,proof};
}

async function request(number,dir){
  if(dir==='sample')return sample(number).target;
  const {blocks}=await import('../portable-inputs/ancestry.mjs');
  const {addresses,payload}=await import('../portable-inputs/prestate.mjs');
  dir=pathOf(dir);
  const target=blocks.find(t=>t.number===number);
  assert(target);
  const get=k=>readRecord(join(dir,k+'.json'));
  assert.equal(get('chain'),'0xaa36a7');
  const h=get('header'),parent=get('parent'),body=get('payload');
  const item=anchor(number,h,parent);
  assert.equal(h.hash,target.hash);
  assert.equal(Number(h.timestamp),1655733600+12*(target.slot-1));
  payload(body,h);
  const [first]=addresses(body.data.message.payload.block_access_list,h.blockAccessListHash);
  assert.equal(first.address,item.address);
  assert.equal(first.keys.length,0);
  return item;
}

async function acquire(provider,target){
  const origin=origins.get(provider);
  assert(origin);
  async function call(id,method,params){
    const r=await read(origin,{jsonrpc:'2.0',id,method,params});
    assert(!r.error&&r.jsonrpc==='2.0'&&r.id===id&&r.result!=null&&Object.keys(r).length===3);
    return r.result;
  }
  assert.equal(await call(1,'eth_chainId',[]),'0xaa36a7');
  await wait(provider==='panda'?15000:4000);
  return call(2,'eth_getProof',[target.address,[],target.selector]);
}

const sha=b=>createHash('sha256').update(b).digest('hex');
export function check(target,proof){
  const {address,storageKeys,stateRoot}=target;
  assert.equal(inspectEthereumStateProof(proof,{address,storageKeys,stateRoot}).proofVerified,true);
  assert.equal(hash(proof.accountProof[0]),stateRoot);
  assert(proof.accountProof.length>1);
  const rest={nodes:proof.accountProof.slice(1),code:[]};
  assert.throws(()=>openFragments([rest]).proofOnly(stateRoot,address),
    e=>e instanceof MissingPiece&&e.kind==='node'&&e.hash===stateRoot);
  const supplied={nodes:proof.accountProof,code:[]};
  const gap=select([supplied],[{kind:'node',hash:stateRoot}]);
  assert.equal(gap.part.nodes.length,1);
  const restored=openFragments([rest,gap.part]).proofOnly(stateRoot,address);
  assert.deepEqual(restored.proof.accountProof,proof.accountProof);
  const fields=['accountProof','address','balance','codeHash','nonce','storageHash','storageProof'];
  assert.deepEqual(Object.keys(proof).sort(),fields);
  for(const k of fields)assert.deepEqual(proof[k],restored.proof[k]);
  // Fixed seven fields, arrays in order, UTF-8 compact JSON without trailing LF.
  const normalized=JSON.stringify(restored.proof,fields);
  return {normalizedProofSha256:sha(normalized),scope:'HISTORICAL_PARENT_FIRST_ACCOUNT_ONLY',stateRoot,
    nodes:proof.accountProof.length,rootBytes:gap.bytes,missingRootRefused:true,
    firstPathRestored:true,otherRequestsVerified:false,executionVerified:false,
    independentCustodyEstablished:false,initialTrustEstablished:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,n,input,file,provider,...extra]=process.argv.slice(2);
  let phase='base';
  try{
    assert(file&&!extra.length&&['12332195','12333044'].includes(n));
    const target=await request(+n,input);
    const online=mode==='fetch',rebuild=mode==='rebuild';
    assert(online?origins.has(provider):(mode==='check'||rebuild)&&!provider);
    phase=online?'chain or first account proof':'local proof';
    let bytes,proof;
    if(online||rebuild){
      proof=online?await acquire(provider,target):sample(+n).proof;
      bytes=Buffer.from(JSON.stringify(proof)+'\n');
    }else{
      bytes=readBytes(file,1<<20);
      proof=parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    }
    phase='verify path';
    const report=check(target,proof);
    assert.deepEqual(proof.accountProof,sample(+n).proof.accountProof);
    if(online||rebuild){
      phase='new file';
      writeFileSync(file,bytes,{flag:'wx',mode:0o600,flush:true});
    }
    console.log(JSON.stringify({parent:Number(n)-1,fileSha256:sha(bytes),...report},null,2));
  }catch{
    console.error('INCOMPLETE at '+phase+'. first.mjs fetch|check|rebuild BLOCK BASE|sample FILE [panda|thirdweb]');
    process.exitCode=1;
  }
}
