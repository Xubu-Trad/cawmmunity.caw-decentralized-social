// Public files and synthetic faults only. Run in isolation with Go cached.
import assert from 'node:assert/strict';
import test from 'node:test';
import {routes} from './public-committee.mjs';
import {keys,historyAddress} from './common-window.mjs';
import {tree} from '../../beacon/header.mjs';
import {bootstrapPin} from './common-reader.mjs';
import {savedPair} from './period-1455/earlier.mjs';
import {ordinaryRange} from './history-range-download.mjs';
import {gethRange,javascriptRange,compareHeld,checkPages} from './history-range.mjs';
import {replayRange,rangeSample,bothRoutes,publicRows} from './range-replay.mjs';
import {readFileSync} from 'node:fs';
import {readLater} from './first-cross.mjs';

const fixed=()=>{
  const {packet,pages}=rangeSample('publicnode');
  const {execution:t,update}=packet,b=update.data.finalized_header.beacon;
  const signed={slot:+b.slot,root:tree(b),hash:t.hash,height:Number(t.number),stateRoot:t.stateRoot};
  return {signed,packet,pages};
};

test('two readers reproduce two selected public points without accepting a sparse history',async()=>{
  const result=await replayRange();
  assert.deepEqual(result.slots,[11918368,11918816]);
  assert.equal(result.signedState.height,12452070);
  assert.equal(result.lookups,32);
  assert.deepEqual(result.gaps,[11918912,11918240]);
  assert.equal(result.comparison,'HELD_POINTS_AGREE');
  assert.equal(result.strictWindow,'HISTORY_GAP');
  assert.equal(result.originalOutcome,'INCOMPLETE');
  for(const k of ['wholeHistoryEstablished','initialTrustEstablished','timestampAuthenticated',
    'custodyEstablished','acceptedCheckpoint','releaseEnabled'])assert.equal(result[k],false);
});

test('a parent lookup is not proof that its boundary was occupied',async()=>{
  // Fixed historical material only. Do not fetch headers by selected root.
  const labels=['publicnode','lodestar'],held=savedPair()[1];
  const mark=Math.max(...labels.map(label=>readLater(label).end));
  const views=[];
  for(const label of labels)views.push(await publicRows(rangeSample(label),label,held,mark));
  const rows=bothRoutes(...views);
  const file=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)));
  const message=h=>h.data.header.message;
  const headers=new Map();
  const remember=h=>headers.set(tree(h),Number(h.slot));
  for(const packet of [readLater('lodestar').packet,file('rejoin/lodestar-diagnostic').packet]){
    remember(packet.update.data.attested_header.beacon);
    remember(packet.update.data.finalized_header.beacon);
  }
  for(const h of file('first-evidence/historical').reports[0].headers)remember(message(h));
  remember(message(file('rejoin/after-cutoff').rows[0].parent));
  remember(message(file('rejoin/reference').header));
  remember(file('direct-example/lodestar').update.data.finalized_header.beacon);
  for(const h of file('direct-example/headers').publicnode)remember(message(h));
  const occupied=[],preceding=[],missing=[],unknown=[];
  for(const [i,{slot,root}] of rows.entries()){
    assert.equal(slot,11918944-32*(i+1));
    if(root===null)missing.push(i+1);
    else if(!headers.has(root))unknown.push(i+1);
    else if(headers.get(root)===slot)occupied.push(i+1);
    else{
      assert.equal(headers.get(root),slot-1);
      preceding.push([i+1,slot,headers.get(root)]);
    }
  }
  assert.deepEqual(occupied,[2,4,6,7,8,13,15,18,26,27,28,29,30]);
  assert.deepEqual(preceding,[[9,11918656,11918655],[16,11918432,11918431]]);
  assert.deepEqual(missing,[1,22]);
  assert.equal(unknown.length,15);
});

test('an old timestamp makes the parent unavailable, including a selected point',async()=>{
  const {signed,packet,pages}=fixed();
  const rows=await javascriptRange(signed,[packet.proof,...pages]);
  assert.equal(rows[0].root,null);
  assert.equal(rows[21].root,null);
  const boots=savedPair().map(h=>h.bootstrap),pins=boots.map(bootstrapPin);
  const compare=(p=pins,b=boots,r=rows)=>compareHeld(r,p,b);
  const good=compare();
  assert.deepEqual(good,{comparison:'HELD_POINTS_AGREE',missingSelectedEvidence:false,
    wholeHistoryEstablished:false,custodyEstablished:false,acceptedCheckpoint:false,releaseEnabled:false});
  const unavailable=structuredClone(rows);
  unavailable.find(v=>v.slot===pins[0].slot).root=null;
  assert.equal(compare(pins,boots,unavailable).comparison,'INCOMPLETE');
  assert.equal(compare(pins,[null,boots[1]]).comparison,'INCOMPLETE');
  const beyond={slot:rows.at(-1).slot-32,root:pins[0].root,digest:pins[0].digest};
  assert.equal(compare([beyond],[null]).comparison,'INCOMPLETE');
  const corrupt=structuredClone(pins);
  corrupt[1].digest='a'.repeat(64);
  assert.equal(compare(corrupt).comparison,'CONFLICT');
  assert.equal(compare(pins,[boots[1],boots[0]]).comparison,'CONFLICT');
  const wrong=structuredClone(unavailable);
  wrong.find(v=>v.slot===pins[1].slot).root='0x'+'5'.repeat(64);
  assert.deepEqual(compare(pins,[null,boots[1]],wrong),{...good,comparison:'CONFLICT',missingSelectedEvidence:true});
  assert.throws(()=>compare([],[]));
  assert.throws(()=>compare(pins.slice().reverse()));
  assert.throws(()=>compare([pins[0],pins[0]]));
  assert.throws(()=>compare(pins,boots,rows.slice(1)));
  const repeat=structuredClone(rows);
  repeat[2].root=repeat[1].root;
  assert.throws(()=>compare(pins,boots,repeat));
});

test('partial, reordered and substituted proof pages stop both readers',async()=>{
  for(const change of [
    p=>p.pop(),p=>p.push(p[0]),p=>p.reverse(),p=>p[2]=p[1],
    p=>p[5].storageProof[0].value='0x1',
    p=>p[4].accountProof.pop(),p=>p[6].storageProof[1].proof.pop(),
    p=>p[1].storageProof[1]=p[1].storageProof[0]
  ]){
    const {signed,packet,pages}=fixed();
    change(pages);
    await assert.rejects(javascriptRange(signed,[packet.proof,...pages]));
    assert.throws(()=>gethRange(packet,signed,pages));
  }
});

test('a competing state or history on either route cannot be voted away',async()=>{
  const {packet,pages,signed}=fixed();
  const other='0x'+'f'.repeat(64);
  for(const state of [{...signed,stateRoot:other},{...signed,hash:other},{...signed,height:signed.height-1}]){
    await assert.rejects(checkPages(state,packet,pages));
  }
  for(const state of [{...signed,root:other},{...signed,slot:signed.slot-32}]){
    assert.throws(()=>gethRange(packet,state,pages));
  }
  const a={rows:[{slot:11918816,root:other}],state:signed};
  assert.throws(()=>bothRoutes(a,{...a,state:{...signed,root:other}}));
  assert.throws(()=>bothRoutes(a,{...a,rows:[{slot:11918816,root:null}]}));
  const held=savedPair()[1];
  const sample=rangeSample('publicnode');
  await assert.rejects(publicRows(sample,'lodestar',held,sample.began-91));
  await assert.rejects(publicRows(sample,'publicnode',held,sample.began-30));
  await assert.rejects(publicRows({...sample,end:sample.began+91},'publicnode',held,sample.began-91));
});

test('both downloads request all 64 public keys in the same order with no held inputs',async()=>{
  const data=['publicnode','lodestar'].map(rangeSample);
  let clock=data[0].began;
  const calls=[[],[]];
  async function get(url,opt){
    const index=data.findIndex(d=>routes[d.packet.label].some(u=>url===u||url.startsWith(u+'/eth/')));
    assert(index>=0);
    const {packet:p,pages}=data[index];
    if(!opt){
      if(url.endsWith('/finality_update'))return p.update;
      if(url.includes('/updates?'))return p.steps;
      if(url.endsWith('/bootstrap/'+tree(p.update.data.finalized_header.beacon)))return p.tip;
      assert(url.endsWith('/headers/'+p.update.data.finalized_header.beacon.parent_root));
      return p.preceding;
    }
    const {method,params,id}=opt.body;
    const send=result=>({id,jsonrpc:'2.0',result});
    if(method==='eth_getBlockByHash'){
      assert.deepEqual(params,[p.execution.hash,false]);
      return send(p.execution);
    }
    assert.equal(method,'eth_getProof');
    const n=calls[index].length;
    assert.deepEqual(params,[historyAddress,keys(11918944-n*128),
      {blockHash:p.execution.hash,requireCanonical:true}]);
    calls[index].push(params[1]);
    return send([p.proof,...pages][n]);
  }
  // Let both simulated responses arrive before advancing the shared clock.
  let holds=0,release;
  const both=new Promise(r=>{release=r});
  const v=await ordinaryRange(get,()=>clock,async()=>{
    if(++holds===2){clock+=16;release()}
    await both;
  });
  assert.equal(holds,2);
  assert.equal(v.length,2);
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(new Set(calls[0].flat()).size,64);
  for(const [i,item] of v.entries())assert.deepEqual(item.pages,data[i].pages);
});
