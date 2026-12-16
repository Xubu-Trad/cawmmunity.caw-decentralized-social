// Request exactly one still-missing deletion sibling from an explicitly
// selected source. No credential, transaction intent, address under review,
// operator status, private endpoint or chain write goes into this command.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {plan} from '../portable-inputs/plan.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {get} from './collect.mjs';
import {checked,limits,json,sha} from './references.mjs';
import {persist,directory} from './rebuild.mjs';
const {keccak256}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const services=new Map([['panda','https://rpc.sepolia.ethpandaops.io'],['thirdweb','https://sepolia.rpc.thirdweb.com']]);

export function checkSibling(proof,request,root,parent){
  assert.equal(request.method,'eth_getProof');
  assert.match(request.name,/^sibling-0x[0-9a-f]{64}\.json$/);
  const [address,storageKeys,selector]=request.params;
  assert.equal(storageKeys.length,1);
  assert.deepEqual(selector,{blockHash:parent,requireCanonical:true});
  inspectEthereumStateProof(proof,{address,storageKeys,stateRoot:root});
  const digest=request.name.slice(8,-5);
  const match=proof.storageProof[0].proof.filter(node=>keccak256(node)===digest);
  assert.equal(match.length,1,'wrong child');
  return digest;
}
export async function supply(block,folder,mode,source,load=get) {
  const row={block,status:'INCOMPLETE',network:mode==='--online',started:new Date().toISOString(),...limits};
  try{
    const item=blocks.find(b=>b.number===block);
    assert(item && (mode==='--file'||mode==='--online'));
    if(mode==='--online')assert(services.has(source));
    directory(folder);
    const dir=join(folder,String(block));
    directory(dir);
    const header=decode(snapshot(join(dir,'header.json')));
    checked(header,item.hash,block);
    const h=checked(decode(snapshot(join(dir,'parent.json'))),header.parentHash,block-1);
    const next=await plan(block,dir);
    const requests=next.requests.filter(x=>/^sibling-0x[0-9a-f]{64}\.json$/.test(x.name));
    if(next.status==='PASS_WITHIN_SCOPE'){
      row.status='ALREADY_COMPLETE';
      return row;
    }
    assert.equal(next.stage,'code and deletion siblings');
    assert(requests.length && requests.length===next.requests.length);
    const request=requests[0];
    row.name=request.name;
    row.parentRoot=h.stateRoot;
    const {method,params}=request;
    assert.equal(method,'eth_getProof');
    assert.deepEqual(params[2],{blockHash:header.parentHash,requireCanonical:true});
    const body={jsonrpc:'2.0',id:1,method,params};
    row.requestSha256=sha(Buffer.from(JSON.stringify(body)));
    let proof;
    if(mode==='--file'){
      row.source='explicit offline file';
      const data=snapshot(source);
      row.rawSha256=sha(data);
      proof=decode(data);
    }else{
      row.source=services.get(source);
      const data=await load(row.source,body,row);
      const rpc=decode(data);
      assert.equal(rpc.jsonrpc,'2.0');
      assert.equal(rpc.id,1);
      if(rpc.error){
        row.rpcCode=Number.isSafeInteger(rpc.error.code)?rpc.error.code:null;
        throw Error('unavailable');
      }
      assert.equal(Object.keys(rpc).length,3);
      proof=rpc.result;
    }
    row.requiredChild=checkSibling(proof,request,h.stateRoot,header.parentHash);
    const data=json(proof);
    assert(data.length<=1048576);
    persist(join(dir,request.name),data);
    row.fileSha256=sha(data);
    row.status='SUPPLEMENT_VERIFIED';
  } catch {
    row.firstUnavailable=row.name||'parent or remaining proof plan';
  } finally {row.finished=new Date().toISOString();}
  return row;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [mode,source,block,folder,...extra]=process.argv.slice(2);
  assert(folder && !extra.length);
  const result=await supply(Number(block),resolve(folder),mode,source);
  console.log(JSON.stringify(result,null,2));
  if(result.status==='INCOMPLETE')process.exitCode=2;
}
