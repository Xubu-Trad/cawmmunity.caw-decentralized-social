// Replay the public examples offline. The only input to the size comparison
// is the actual length of each serialized batch. No archive URL or live data.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {examples} from './combine-check.mjs';
import {start,repair} from './plan.mjs';
import {split} from './pieces.mjs';
import {answer} from './project.mjs';
import {combine} from './combine.mjs';
import {fromProofs,fromTables} from './account.mjs';

const encode=rows=>Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join(''),'utf8');
const fields=['account','pool','walletNonce','walletTokens'];
const metrics=['rounds','requestBytes','responseBytes','totalBytes','packedBytes'];
const scenarios=['fresh','poolLost','onlyStake','metadataLost','oneBaseLost','openingHeld'];
function retain(first,mode) {
  assert(scenarios.includes(mode));
  if(mode==='fresh')return [];
  const rows=structuredClone(first.responses);
  // Public example order from start(). Pool key 1 is the bonded amount.
  // Keys 4 and 7 describe where to look for rewards.
  assert.equal(rows.length,4);
  assert.equal(rows[2].storageProof.length,8);
  if(mode==='poolLost')rows.splice(2,1);
  if(mode==='onlyStake')rows[2].storageProof=rows[2].storageProof.slice(1,2);
  if(mode==='metadataLost')rows[2].storageProof=rows[2].storageProof.filter((_,i)=>i!==4&&i!==7);
  if(mode==='oneBaseLost')rows[2].storageProof.shift();
  return [encode(rows)];
}

// A round can contain several independent role requests. The next batch
// depends on a verified response. Only missing inputs count toward repair.
function recover(example,initial,held,mode,alternate,repack) {
  const {headers,roles,pins,frame}=example;
  const store=held.slice();
  const combineNow=()=>combine(headers,roles,store,pins).bytes;
  const read=()=>fromProofs(headers,roles,store,pins);
  const fix=()=>repair(headers,roles,store,pins,{restoreStart:alternate&&mode!=='fresh'});
  if(repack&&store.length)store.splice(0,store.length,combineNow());
  let q=mode==='fresh'?start(headers,roles,pins,{compact:alternate}):fix();
  const anchor=initial[0].params[2];
  let rounds=0,requestBytes=0,responseBytes=0,blocked=0;
  const seen=new Set();
  for(const raw of held)for(const line of raw.toString('utf8').trimEnd().split('\n')){
    const account=JSON.parse(line);
    for(const item of account.storageProof)seen.add(account.address+'/'+item.key);
  }
  while(q.length){
    assert(++rounds<=3);
    if(store.length){
      assert.throws(read,/unproven role|missing holding path/);
      blocked++;
    }
    for(const item of q){
      assert.equal(item.method,'eth_getProof');
      const [address,keys,selector]=item.params;
      assert.deepEqual(selector,anchor);
      assert.equal(selector.requireCanonical,true);
      for(const key of keys){
        const path=address+'/'+key;
        assert(!seen.has(path),'Duplicate or retained key');
        seen.add(path);
      }
    }
    requestBytes+=encode(q).length;
    const batch=answer(frame,pins,q).raw;
    responseBytes+=batch.length;
    store.push(batch);
    if(repack)store.splice(0,store.length,combineNow());
    q=fix();
  }
  // An empty batch marks the end of planning, never acceptance.
  const result=read(),packed=combineNow();
  assert.equal(result.checkedSlots,seen.size);
  assert.equal(result.status,'INCOMPLETE_HISTORY');
  assert.equal(result.checkedPublications,0);
  assert.deepEqual(fromProofs(headers,roles,[packed],pins),result);
  assert(combine(headers,roles,[packed],pins).bytes.equals(packed));
  const totals={rounds,requestBytes,responseBytes,totalBytes:requestBytes+responseBytes,packedBytes:packed.length};
  return {result,packed,totals,blocked};
}

function group(rows) {
  const range=seq=>[Math.min(...seq),Math.max(...seq)];
  return Object.fromEntries(['ordinary','alternative','difference'].map(which=>[which,
    Object.fromEntries(metrics.map(k=>[k,range(rows.map(pair=>which==='difference'?
      pair[1][k]-pair[0][k]:pair[which==='alternative'?1:0][k]))]))]));
}

export function measure(){
  const corpus=examples();
  const counts={verified:0,prematureReadsRejected:0,equalPackedPairs:0,comparisons:0};
  const cases={};
  let positiveExamples,zeroExamples;
  for(const mode of scenarios){
    const rows={positive:[],zero:[]};
    for(const sample of corpus){
      const {headers,roles,frame,pins}=sample;
      const expected=fromTables([...headers,split(frame).state],pins);
      assert.match(expected.account.Stake,/^(?:0|[1-9][0-9]*)$/);
      const kind=expected.account.Stake==='0'?'zero':'positive';
      const opening=start(headers,roles,pins);
      const held=retain(answer(frame,pins,opening),mode);
      const pair=[false,true].map(alternate=>{
        const regular=recover(sample,opening,held,mode,alternate,false);
        const folded=recover(sample,opening,held,mode,alternate,true);
        assert.deepEqual(regular.totals,folded.totals);
        assert.deepEqual(regular.result,folded.result);
        assert(regular.packed.equals(folded.packed));
        for(const key of fields)assert(Object.hasOwn(expected,key)&&
          isDeepStrictEqual(regular.result[key],expected[key]),'Accounting disagreement');
        counts.prematureReadsRejected+=regular.blocked+folded.blocked;
        counts.verified+=2;
        return regular;
      });
      counts.comparisons++;
      if(pair[0].packed.equals(pair[1].packed))counts.equalPackedPairs++;
      rows[kind].push(pair.map(v=>v.totals));
    }
    positiveExamples??=rows.positive.length;
    zeroExamples??=rows.zero.length;
    assert(positiveExamples>0&&zeroExamples>0);
    assert.equal(positiveExamples,rows.positive.length);
    assert.equal(zeroExamples,rows.zero.length);
    cases[mode]={positive:group(rows.positive),zero:group(rows.zero)};
  }
  return {scope:'PUBLIC_INVENTED_EXAMPLES',format:'UTF8_NDJSON_WITH_FINAL_LF',
    status:'INCOMPLETE_HISTORY',checkedPublications:0,externalCustody:'NOT_RUN',
    independentCheckpoint:'NOT_RUN',networkPerformanceMeasured:false,
    positiveExamples,zeroExamples,...counts,cases};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.length!==2){
    console.error('Use only the built-in invented examples. No inputs accepted.');
    process.exitCode=2;
  }else{
    try{console.log(JSON.stringify(measure(),null,2));}
    catch{console.error('INCOMPLETE. Check the pinned local examples and readers.');process.exitCode=1;}
  }
}
