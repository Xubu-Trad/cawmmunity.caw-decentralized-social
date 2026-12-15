// Negative controls for real historical inputs. No requests are sent to a provider.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync,writeFileSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {blocks,bindTarget,links} from './ancestry.mjs';
import {addresses,census} from './prestate.mjs';
import {parseIntents,evaluate,unique} from './search.mjs';
import {serialize} from './serialize.mjs';
import {word} from '../../observer/state.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';

const {keccak256}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const load=f=>decode(snapshot(f));
const change=v=>word(BigInt(v)^1n);
const present=(ok,msg)=>{if(!ok)throw Error(msg)};

export async function headerControls(points){
  const dir=mkdtempSync(join(tmpdir(),'caw-link-controls-'));
  try{
    const {verified}=await links(points);
    const plan=load(join(points,'path.json'));
    const tests=[];
    const replace=async(name,edit)=>{
      const view=structuredClone(plan);
      edit(view);
      writeFileSync(join(dir,'path.json'),JSON.stringify(view),{mode:0o600});
      await assert.rejects(links(dir));
      tests.push(name);
    };
    for(const t of blocks){
      for(const tag of ['touch-'+(t.number+1),'touch-'+(t.number+2),'base-'+t.slot]){
        copyFileSync(join(points,tag+'.json'),join(dir,tag+'.json'));
      }
    }
    writeFileSync(join(dir,'path.json'),JSON.stringify(plan),{mode:0o600,flag:'wx'});
    await links(dir);
    await replace('missing second proof',v=>v.proofs.pop());
    await replace('wrong execution link',v=>{v.headers[1].stateRoot=change(v.headers[1].stateRoot)});
    await replace('wrong storage claim',v=>{
      const item=v.proofs[1].storageProof[0];item.value='0x'+(1n^BigInt(item.value)).toString(16);
    });
    await replace('substituted bootstrap',v=>{v.bootstrap=load(join(points,'base-11788928.json'))});
    await replace('different initial slot',v=>{v.slot+=32});
    await replace('missing descendant',v=>{v.targets.pop()});
    for(const t of blocks){
      const a=load(join(points,'touch-'+(t.number+1)+'.json'));
      const b=load(join(points,'touch-'+(t.number+2)+'.json'));
      const start=load(join(points,'base-'+t.slot+'.json'));
      bindTarget(t,verified.blocks,a,b,start);
      assert.throws(()=>bindTarget(t,verified.blocks,b,a,start));
      assert.throws(()=>bindTarget(t,verified.blocks,a,b,load(join(points,'base-11788928.json'))));
      tests.push('swapped headers '+t.number,'different target beacon '+t.number);
    }
    return tests;
  }finally{rmSync(dir,{recursive:true,force:true})}
}

export async function stateControls(target,provider,dir,requests){
  const data=await census(target.number,provider,dir);
  const {witness,header,body}=data;
  const doc=load(join(dir,'payload.json'));
  const asks=parseIntents(requests);
  const checks=[];
  const refuse=(name,action)=>{assert.throws(action);checks.push(name)};
  const bad=(name,mutate)=>{
    const next=structuredClone(doc);
    mutate(next.data.message);
    refuse(name,()=>serialize(data,next));
  };
  serialize(data,doc);
  bad('substituted BAL',m=>{m.payload.block_access_list='0xc0'});
  bad('different beacon parent',m=>{m.parent_beacon_block_root=change(m.parent_beacon_block_root)});
  bad('unreviewed execution requests',m=>{m.execution_requests.deposits.push({})});
  bad('altered base fee',m=>{m.payload.base_fee_per_gas=String(1n+BigInt(m.payload.base_fee_per_gas))});
  const name=join(dir,'proof-0-0.json');
  const proof=load(name);
  const [q]=addresses(doc.data.message.payload.block_access_list,header.blockAccessListHash);
  const opts={address:q.address,storageKeys:q.keys.slice(0,8),stateRoot:data.stats.parentRoot};
  inspectEthereumStateProof(proof,opts);
  refuse('wrong proof root',()=>inspectEthereumStateProof(proof,{...opts,stateRoot:header.stateRoot}));
  refuse('changed balance',()=>inspectEthereumStateProof({...proof,balance:'0x'+(1n^BigInt(proof.balance)).toString(16)},opts));
  const cases=[
    ['no parent header',{...witness,headers:[]},/witness header count/],
    ['missing state',{...witness,state:[]},/missing trie node|missing state|not found|incomplete witness|unavailable state/]
  ];
  // Remove only the extra nodes selected by the deletion rule. At least one
  // control must reproduce the missing-branch failure of the first attempt.
  const count=data.stats.supplementalResponses;
  let withoutSiblings='NO_EXTRA_BRANCHES';
  if(count){
    const original={...witness,state:witness.state.slice(0,-count)};
    try{
      evaluate({...data,witness:original},target,asks);
      withoutSiblings='EXTRA_REDUNDANT';
    }catch(e){
      const detail=e.stderr?.toString()||'';
      assert.match(detail,/missing trie node/);
      const missing=/missing trie node ([a-f0-9]{64})/.exec(detail)?.[1];
      present(missing && witness.state.slice(-count).some(v=>keccak256(v)==='0x'+missing),'unexpected branch failure');
      withoutSiblings='MISSING_COMMITTED_CHILD';
      checks.push('incomplete branch evidence');
    }
  }
  if(target.number===12333044)assert.equal(withoutSiblings,'MISSING_COMMITTED_CHILD');
  for(const [label,w,why] of cases){
    assert.throws(()=>evaluate({...data,witness:w},target,asks),e=>why.test(e.stderr?.toString()||''));
    checks.push(label);
  }
  const swapped=[...body.transactions];
  [swapped[0],swapped[1]]=[swapped[1],swapped[0]];
  assert.throws(()=>evaluate({...data,body:{...body,transactions:swapped}},target,asks),
    e=>/body commitment/.test(e.stderr?.toString()||''));
  checks.push('reordered body');
  const records=evaluate(data,target,asks).found;
  if(target.number===12333044){
    assert.equal(records.length,2);
    const changed=asks.map(x=>({...x,signingHash:change(x.signingHash)}));
    const found=evaluate(data,target,changed);
    assert.equal(found.found.length,0);
    refuse('wrong request digest',()=>unique([found],0));
    refuse('ambiguous match',()=>unique([{found:records},{found:records}],1));
  }
  return {block:target.number,withoutSiblings,matched:records.length,refused:checks};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [points,archive,intents,...extra]=process.argv.slice(2);
    const files=extra[0]==='--files';
    assert.ok(points && archive && intents && extra.length===(files?1:0));
    const headers=await headerControls(resolve(points));
    const requests=load(resolve(intents));
    const results=[];
    for(const [i,t] of blocks.entries()){
      const provider=files?'files':i?'thirdweb':'panda';
      results.push(await stateControls(t,provider,join(resolve(archive),files?String(t.number):t.number+'-'+provider),requests));
    }
    assert.deepEqual(results.map(x=>x.matched),[0,2]);
    console.log(JSON.stringify({result:'PASS_WITHIN_SCOPE',headers,results,
      standaloneFinalityVerified:false,publicSigning:false},null,2));
  }catch{
    console.error('INCOMPLETE. Inspect the archive and all expected refusals.');
    process.exitCode=1;
  }
}
