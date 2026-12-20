// Coverage controls using two fixed Sepolia reference roots as test inputs.
// This command does not establish their provenance or certify a balance.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {address} from '../../pilot/roots.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {place} from './shuffled-pilot.mjs';
import {check} from './by-height.mjs';
import {continuedPath} from './projected.mjs';

const first={height:12373674,stateRoot:'0x870ce576e058177b5e364c6d16c3d135cb487e03cf4158d1bc37a24bdaa2dc91'};
const last={height:12378167,stateRoot:'0xc718d44d566b9c4ffa7ba99e67f0a7994fd3a462b7084c9fa75552c79e629dbd'};
const parentHash='0x7fac49de79a684aa4a54a153455763d0a01d82c30c99e38f223bcbeffba6ce75';
const start={network:11155111,verifiedAncestry:true,signaturesAgree:true,parentHash,
  execution:last.height,checkpoint:11838432,fingerprint:'4374b3114a27f007e3fc89636a02b89991935192f4a6c621fd437478b39f4356'};

export async function controls(paths,proofs){
  const raw=decode(snapshot(join(proofs,'unordered.json'),2<<20));
  const history=decode(snapshot(join(paths,'path.json'),2<<20));
  const expected=place(raw,first,last);
  assert(raw.length===8&&expected.every(x=>x.accounts?.length===4));
  let permutations=0,gaps=0,duplicates=0,changes=0,missingPilot=0;
  for(let i=0;i<8;i++){
    const rotated=raw.slice(i).concat(raw.slice(0,i));
    for(const rows of [rotated,rotated.toReversed()]){
      assert.deepEqual(place(rows,first,last),expected);
      permutations++;
    }
    const open=place(rotated.slice(1),first,last);
    const short=open.filter(x=>x.need.length);
    assert.equal(short.length,1);
    assert(!Object.hasOwn(short[0],'accounts')&&short[0].need.length===1);
    assert.equal(open.filter(x=>x.accounts?.length===4).length,1);
    if(rotated[0].address===address){
      assert(!short[0].projectionsKnown&&short[0].need[0]==='pilot');
      missingPilot++;
    }else assert(short[0].projectionsKnown&&!short[0].need.includes('pilot'));
    gaps++;
    assert.throws(()=>place(rotated.with(0,rotated[1]),first,last));
    duplicates++;
    const v=rotated[0];
    const changed={...v,balance:v.balance==='0x0'?'0x1':'0x0'};
    assert.throws(()=>place(rotated.with(0,changed),first,last));
    assert.throws(()=>place(rotated.with(0,{...v,accountProof:[]}),first,last));
    assert.throws(()=>place(rotated.with(0,{...v,height:first.height}),first,last));
    changes+=3;
  }
  assert.equal(missingPilot,2);
  const previous={schema:'caw/sepolia/by-height/1',checkpoint:start.fingerprint,network:11155111,
    height:first.height,headers:history.headers,history:history.history,accounts:expected[0].accounts};
  const header=previous.headers[0];
  const invalid=[
    {...previous,headers:[header]},
    {...previous,headers:previous.headers.toReversed()},
    {...previous,history:[]},
    {...previous,headers:previous.headers.with(0,{...header,stateRoot:first.stateRoot})},
    {...previous,accounts:expected[1].accounts},
    {...previous,accounts:previous.accounts.toReversed()}
  ];
  const js=await check(start,first.height,previous);
  assert.equal(js.stateRoot,first.stateRoot);
  const go=continuedPath(start,previous);
  assert.equal(go.StateRoot,first.stateRoot);
  for(const row of invalid){
    await assert.rejects(()=>check(start,first.height,row));
    assert.throws(()=>continuedPath(start,row));
  }
  return {scope:'FIXED_STATE_COVERAGE_CONTROLS',permutations,missingSinglePaths:gaps,
    missingPilot,refusedDuplicates:duplicates,refusedChangedProofs:changes,
    refusedHistoryOrOrderByEachReader:invalid.length,signedHistoryChecked:false,publicTransactions:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  controls(...process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Keep missing and refused evidence distinct.');
    process.exitCode=1;
  });
}
