// Fixed historical linked window from #85. All engine work is local.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {requireObserver} from '../portable-inputs/measure.mjs';
import {payload} from '../portable-inputs/prestate.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {execute,sha} from '../diverse/engines.mjs';
import {fromGeth} from '../receipts/compare.mjs';
import {readWindow} from './window.mjs';
import {instrument,views} from './driver.mjs';
import {advance,select,verifyViews} from './reconcile.mjs';
import {proofControls,continuityControls} from './controls.mjs';
const store=(dir,key,value)=>writeFileSync(join(dir,key+'.json'),JSON.stringify(value),{flag:'wx',mode:0o600});
const first=12339356,last=12339359;
export async function run(observer,samples,funding,archive,envelopes,args=[],progress=()=>{}){
  let stage='observer',height=first;
  const work=mkdtempSync(join(tmpdir(),'caw-linked-'));
  function start(next){stage=next;progress(height,stage)}
  try{
    const source=requireObserver(observer);
    const load=name=>import(pathToFileURL(join(source,name+'.mjs')).href);
    const {prepare,parent}=await load('inputs');
    const {python}=await load('driver');
    const {verify,controls}=await load('compare');
    const {reviewedBinary}=await load('reviewed');
    const binarySha256=reviewedBinary(args,process.env.CAW_ETHREX_SHA256);
    const known=JSON.parse(readFileSync(join(source,'result.json'))).blocks.slice(-4);
    start('witness set');
    assert.equal(samples===null,funding===null,'select the full archive or a four-block copy');
    const small=samples===null;
    const cases=small?readWindow(archive,parent,known):(await prepare(samples,funding,archive,work)).slice(-4);
    assert.deepEqual(cases.map(x=>Number(x.header.number)),[first,first+1,first+2,last]);
    start('driver');
    const go=instrument(work,source);
    let prior={carry:false};
    const seen={accounts:new Map(),words:new Map(),next:first},checks=[];
    for(const [i,{header,input}] of cases.entries()){
      height=first+i;
      const n=height,expected=known[i];
      start('linked header');
      const prev=parent(input,header);
      assert.equal(n,expected.block);
      assert.equal(sha(input),expected.inputSha256);
      assert.equal(header.hash,expected.hash);
      assert.equal(prev.hash,expected.parentHash);
      assert.equal(prev.stateRoot,expected.parentState);
      assert.equal(Number(header.slotNumber),11796750+i);
      const {body,witness}=unpack(input,header);
      start('EELS state and access list');
      const eels=views(input,work);
      const access=select(eels.raw,header.blockAccessListHash);
      const anchors=[prev.stateRoot,header.stateRoot];
      assert.deepEqual(eels.anchors,anchors);
      if(envelopes){
        start('separate payload comparison');
        const data=decode(snapshot(join(envelopes,Number(header.slotNumber)+'.json'),5*2**20));
        const other=payload(data,header);
        assert.deepEqual(other.transactions,body.transactions);
        assert.deepEqual(other.withdrawals,body.withdrawals);
        assert.equal(data.data.message.payload.block_access_list,eels.raw);
      }
      start('Geth linked execution');
      const folder=(name,anchor=prior,proof=witness)=>{
        const root=join(work,n+'-'+name);
        mkdirSync(root,{mode:0o700});
        for(const [k,v] of Object.entries({body,header,witness:proof,prior:anchor,groups:access.batches})){
          store(root,k,v);
        }
        return root;
      };
      const dir=folder('measured');
      const {point,rows,before,after}=go.run(dir,header.hash);
      assert.deepEqual(point,{number:n,hash:header.hash,stateRoot:header.stateRoot,gasUsed:Number(header.gasUsed)});
      assert.equal(before.word,expected.before.word);
      assert.equal(after.word,prev.hash);
      if(prior.carry)assert.deepEqual(prior.point,{number:n-1,hash:prev.hash,stateRoot:prev.stateRoot,gasUsed:Number(prev.gasUsed)});
      start('trie paths and read continuity');
      const proof=JSON.parse(snapshot(join(dir,'views.json'),32*2**20));
      const state=verifyViews(anchors,access,proof,eels);
      const negative=proofControls(proof,access.queries);
      negative.continuity=continuityControls(seen,n,eels.rows);
      const linked=advance(seen,n,eels.rows);
      if(i)assert.ok(linked.adjacent && linked.adjacentWords);
      start('execution gas and ordered receipts');
      const transcript=fromGeth(dir,header.hash);
      const second=python(input,work);
      const extra=execute(input,{binary:process.env.CAW_ETHREX,binarySha256});
      assert.deepEqual(second.anchors,[[prev.hash,prev.stateRoot],[header.hash,header.stateRoot]]);
      assert.deepEqual(before,second.before);
      assert.deepEqual(after,second.after);
      assert.deepEqual(before,expected.before);
      assert.deepEqual(after,expected.after);
      const values=[input,header,transcript,second.report,extra,rows,second.rows];
      const receipts=verify(...values);
      assert.deepEqual(receipts,expected.receipts);
      assert.equal(receipts.matched,body.transactions.length);
      assert.equal(BigInt(receipts.blockGas),BigInt(point.gasUsed));
      assert.equal(extra.requestRoot,expected.requestRoot);
      assert.equal(header.transactionsRoot,expected.transactionsRoot);
      assert.equal(header.receiptsRoot,expected.receiptsRoot);
      assert.equal(header.stateRoot,expected.stateRoot);
      if(n===last){
        assert.equal(before.funding,null);
        assert.equal(after.funding.wei,'2500000000000000000');
        assert.equal(after.funding.nonce,'0');
      }
      start('negative checks');
      negative.gas=controls(...values);
      if(prior.carry){
        const reject=(key,change,re)=>go.refuse(folder(key,{carry:true,point:{...prior.point,...change}}),header.hash,re);
        reject('stale',{number:n-2},/unlinked prior result/);
        reject('root',{stateRoot:header.stateRoot},/previous computed state/);
        reject('gas',{gasUsed:prior.point.gasUsed+1},/previous measured gas/);
        reject('fee',{gasUsed:Number(checks.at(-1).receipts.cumulativeGas)},/previous measured gas/);
        go.refuse(folder('header',prior,{...witness,headers:[]}),header.hash,/witness header count/);
        go.refuse(folder('nodes',prior,{...witness,state:[]}),header.hash,/missing trie node|missing state|not found|incomplete witness|unavailable state/);
        negative.prior=['stale height','wrong root','wrong measured gas','receipt total as gas parent','missing ancestor','missing state'];
      }
      checks.push({block:n,hash:point.hash,parent:prev.hash,carried:prior.carry,anchors,
        parentGas:Number(prev.gasUsed),baseFeeWei:BigInt(header.baseFeePerGas).toString(),
        inputSha256:sha(input),accessHash:header.blockAccessListHash,transactionsRoot:header.transactionsRoot,
        receiptsRoot:header.receiptsRoot,state,linked,receipts,negative});
      prior={carry:true,point};
      start('complete');
    }
    const totals={blocks:checks.length,uniqueAccounts:seen.accounts.size,
      accountObservations:0,wordObservations:0,proofPages:0,receipts:0,reverted:0,logs:0,linkedAccounts:0,linkedWords:0};
    for(const row of checks){
      totals.accountObservations+=2*row.state.report.accounts;
      totals.wordObservations+=2*row.state.report.keys;
      totals.proofPages+=row.state.proofPages[0]+row.state.proofPages[1];
      totals.receipts+=row.receipts.matched;
      totals.reverted+=row.receipts.reverted;
      totals.logs+=row.receipts.logs;
      totals.linkedAccounts+=row.linked.adjacent;
      totals.linkedWords+=row.linked.adjacentWords;
    }
    assert.equal(totals.receipts,806);
    return {result:'PASS_WITHIN_SCOPE',scope:'FOUR_LINKED_HISTORICAL_SEPOLIA_BLOCKS',
      observer:'b8de209b99eed81887318a874c4b4d8bddd83c2c',ethrexPayloadOnly:binarySha256,
      source:small?'four public witnesses and pinned historical child':'fixed witness archive and pinned historical child',separatePayloadCompared:!!envelopes,
      historyFundingExample:'absent to 2500000000000000000 wei, nonce zero',
      signaturesVerifiedHere:false,initialTrustEstablished:false,operatorIndependenceEstablished:false,
      publicCawVerified:false,walletInteraction:false,deploymentEnabled:false,totals,checks};
  }catch(e){
    const failure=new Error('INCOMPLETE at '+height+' / '+stage,{cause:e});
    throw failure;
  }finally{rmSync(work,{recursive:true,force:true})}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [observer,samples,funding,archive,more,...args]=process.argv.slice(2);
    assert.ok(more,'Usage: run.mjs OBSERVER SAMPLES FUNDING ARCHIVE PAYLOADS_OR_DASH');
    const report=await run(resolve(observer),samples==='-'?null:resolve(samples),funding==='-'?null:resolve(funding),resolve(archive),
      more==='-'?null:resolve(more),args,(n,p)=>console.error(n,p));
    console.log(JSON.stringify(report,null,2));
  }catch(e){
    console.error(e.message.startsWith('INCOMPLETE at ')?e.message:'INCOMPLETE. Check input selection.');
    process.exitCode=1;
  }
}
