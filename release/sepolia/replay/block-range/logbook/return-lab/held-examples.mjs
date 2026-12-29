// A development fixture only. No paths, network, supplied selectors or
// external archive. Only the published fictional chains and prefixes.
import assert from 'node:assert/strict';
import {successive} from '../photo-example.mjs';
import {bytes,digest,encode,walk,limits,anchor,commitment,rebuild} from '../range-reader.mjs';
import {rawData} from '../custody-archive-fixture.mjs';
import {recoverRange} from '../recover.mjs';
import {tableWitness,data} from '../../state/trie.mjs';
import {openFragments} from '../../../fragments/store.mjs';
import {observation,prepare} from '../transfer-boundaries.mjs';

// The older twelve-block control has a different ledger and an empty
// wallet storage trie. Start with its published node fragments and tables.
// This reconstructs invented RPC answers, never pre-outage possession.
function previous(end){
  const {parts,roles,frames}=rawData('example');
  const [,headers,nodes,tables]=JSON.parse(frames[end===11?0:1]);
  const db=openFragments([{nodes,code:[]}]);
  const blocks=Array.from({length:end},(_,j)=>parts.blocks.get(j+1)[0]);
  const pairs=new Map(tables.map(([addr,,cells])=>[addr,tableWitness(cells)]));
  const root=blocks.at(-1).stateRoot;
  assert.equal(root,headers[0][3]);
  function proof(addr,keys=[]){
    const row=db.proofOnly(root,addr).proof;
    const table=pairs.get(addr);
    assert.equal(row.storageHash,table.root);
    return {...row,storageProof:keys.map(k=>table.proof(data(k,32)))};
  }
  const batch=blocks.flatMap((_,i)=>parts.batches.get(i+1)??[]);
  const list=arr=>Buffer.concat(arr.map(encode));
  const held=[encode('0xaa36a7'),list(blocks),list(batch),list(roles.map(([address])=>proof(address)))];
  const settings=limits(String(end),blocks[0].parentHash.slice(2),roles);
  const pins=anchor(settings,held[1],held[3]);
  const round=digest(['invented prior example',end]),reference=commitment(pins,round);
  const view=recoverRange(held.slice(1,4),pins),answers=[];
  for(let pass=1;pass<=2;pass++){
    const step=walk(view,answers);
    if(step.complete)break;
    assert.equal(step.stage,pass);
    for(const {params:[addr,keys,block]} of step.ask){
      assert.equal(block.blockHash,pins.tip);
      answers.push(proof(addr,keys));
    }
  }
  held.push(list(answers));
  const {receipt}=rebuild(held,settings,round,reference);
  return {settings,held,round,reference,seal:encode(receipt)};
}

function sample(branch,last){
  const heights=[11,12,15,16,17].filter(n=>n<=last);
  const rows=heights.map(n=>branch==='prior'?previous(n):successive(n,n<16?'a':branch));
  const {settings,held,seal}=rows.at(-1);
  function record({settings,held,round,reference}){
    const [,headers,,programs]=held;
    const tip=JSON.parse(headers.toString().trim().split('\n').at(-1)).hash.slice(2);
    const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
    return {settings,reference,round,tip,headers,programs,seal};
  }
  const card=observation(record(rows[0]),record(rows.at(-1)));
  const reader=prepare({card,outside:bytes(card),original:seal,retained:bytes(seal),ordinary:held});
  assert.deepEqual(reader.required,heights.slice(0,-1));
  const prior=new Map(reader.required.map((h,i)=>[h,rows[i].held[4]]));
  const receipt=reader.inventory(prior);
  reader.restore(prior,receipt,bytes(receipt));
  const file=b=>b.toString('base64');
  return {card:file(card),outside:bytes(card),seal:file(seal),prior:bytes(seal),
    inventory:file(receipt),retained:bytes(receipt),ordinary:held.map(file),
    earlier:Object.fromEntries([...prior].map(([h,bytes])=>[h,file(bytes)]))};
}

assert.equal(process.argv.length,2);
for(const [branch,end] of [['a',17],['b',17],['a',15],['a',12],['prior',12]]){
  process.stdout.write(JSON.stringify(sample(branch,end))+'\n');
}
