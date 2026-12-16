// Request matching is independent of parent proofs and local execution.
// It never accepts a transaction hash, receipt, block index or outcome as a selector.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {payload,addresses} from '../portable-inputs/prestate.mjs';
import {parseIntents,unique} from '../portable-inputs/search.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {orderedEnvelopeRoot} from '../../../../reference/ethereum-block-transactions.mjs';

export const sha=b=>createHash('sha256').update(b).digest('hex');
export const json=record=>Buffer.from(JSON.stringify(record)+'\n');
export const controls=fileURLToPath(new URL('../portable-inputs/intent.json',import.meta.url));
export const limits=Object.freeze({initialTrustEstablished:false,operatorIndependenceEstablished:false,
  sourceAttributionVerified:false,fundedAccountVerified:false,executionVerified:false,publicActivation:false});
const {Transaction}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
export function checked(raw,hash,number){
  const now=Math.floor(Date.now()/1000);
  return verifySepoliaHeader(raw,{hash,number,now,maxAgeSeconds:now,maxFutureSeconds:0});
}

export function bodyFiles(folder,target,asks) {
  assert(blocks.includes(target));
  const read=name=>snapshot(join(folder,String(target.number),name+'.json'));
  const files={chain:read('chain'),header:read('header'),payload:read('payload')};
  assert.equal(decode(files.chain),'0xaa36a7');
  const header=decode(files.header),doc=decode(files.payload);
  const {number,hash,slot}=target;
  const tip=checked(header,hash,number);
  assert.equal(tip.timestamp,1655733600+12*(slot-1));
  const raw=doc.data.message.payload.block_access_list;
  const accountList=addresses(raw,header.blockAccessListHash);
  const body=payload(doc,header);
  assert.equal(body.transactions.length,header.transactions.length);
  const envelopes=body.transactions.map(s=>{
    assert(typeof s==='string' && /^0x(?:[a-f0-9]{2})+$/.test(s));
    return Buffer.from(s.slice(2),'hex');
  });
  const root=orderedEnvelopeRoot(envelopes);
  assert.equal(root,header.transactionsRoot);
  const found=[];
  for(const [index,bytes] of body.transactions.entries()){
    const tx=Transaction.from(bytes);
    assert(tx.chainId===11155111n && tx.serialized===bytes && tx.from);
    assert.equal(tx.hash,header.transactions[index]);
    for(const [request,ask] of asks.entries()){
      if(tx.from===ask.sender && tx.unsignedHash===ask.signingHash)
        found.push({request,block:number,index,transaction:tx.hash});
    }
  }
  return {files,header,body,accountList,report:{block:number,hash,root,transactions:envelopes.length,
    headerGas:Number(header.gasUsed),bodyHash:sha(json(body)),accounts:accountList.length,found}};
}
export function identify(source,requests=decode(snapshot(controls,4096))){
  const asks=parseIntents(requests);
  const data=blocks.map(t=>bodyFiles(source,t,asks));
  const rows=data.map(x=>x.report);
  return {data,report:{status:'REFERENCES_ONLY',scope:rows.map(({found,...rest})=>rest),
    results:asks.map((_,i)=>unique(rows,i)),...limits}};
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    assert.equal(process.argv.length,3);
    console.log(JSON.stringify(identify(resolve(process.argv[2])).report,null,2));
  }catch{
    console.log(JSON.stringify({status:'INCOMPLETE',stage:'body or request matching',...limits}));
    process.exitCode=2;
  }
}
