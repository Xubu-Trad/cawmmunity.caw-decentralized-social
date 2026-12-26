// Use the actual public 12-block receipt book and its two state snapshots.
// No secrets, provider, server, services or wallet. The arrivals are invented.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {answer} from '../state/project.mjs';
import {allTrialViews} from './recover.mjs';
import {collectPaths} from './custody-paths.mjs';
import {buildWithPaths} from './custody.mjs';
import {run} from './custody-round.mjs';
import {arrival,digest,outcome} from './custody-visit.mjs';
import {transferred} from './custody-check-book.mjs';
import {prepare,freeze,included,opening,compare} from './custody-first-check.mjs';

const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const raw=k=>readFileSync(new URL('./example/'+k,import.meta.url));
const pin=n=>digest('fixture',n);
const kind='example-paths',round=pin(1),fp=pin(2),rev=pin(3).slice(0,40);
const pair=f=>['a','b'].map(f);
async function sample(){
  const files=['blocks','receipts','proofs'].map(k=>raw(k+'.ndjson'));
  const pins=JSON.parse(raw('pins.json'));
  const h=allTrialViews(files,pins),proofs=[];
  for(const point of [11,12]){
    const copy=raw(point===11?'before.json':'after.json');
    const result=await collectPaths(h,point,'paths',q=>answer(copy,{...pins,point},[q]).responses[0]);
    assert.equal(result.report.accountStorageCompared,true);
    proofs.push(result.packet);
  }
  return buildWithPaths(files,pins,proofs,'paths');
}

const source=await sample();
function exercise(){
  const slots=pair(k=>run(source,'offer',k,round,[]).offer);
  const seal=run(source,'confirm','a',round,slots).seal;
  const ready=pair((k,i)=>{
    const mode=i?'held':'records';
    return arrival(rev,[k,kind,mode,round,fp],pin(10+i),[...slots,seal],
      {matchesEarlierCard:true,checkedPriorAgreement:true,kind,mode,temporaryLocationDetected:true,files:i?33:8});
  });
  const previous=pin(4),salt=pin(5),challenge=digest('post-cutoff',previous,salt);
  const issue={stage:'issue',at:1800000000000,error:100,previous,salt,challenge};
  const issued=createHash('sha256').update(JSON.stringify(issue,null,2)+'\n').digest('hex');
  const fields=[...slots,seal,challenge],masks=[pin(6),pin(7)];
  const book=source.standalone();
  const answers=pair(k=>run(source,'answer',k,round,fields));
  const local=pair((k,i)=>prepare(issued,challenge,ready[i],answers[i],book,masks[i]));
  const frozen=freeze(issued,issue,local.map(x=>x.first),issue.at+201,100);
  const review={stage:'review',previous:issued,at:issue.at+402,error:100};
  review.reports=pair((k,i)=>{
    included(frozen,issued,local[i]);
    const peer=answers[1-i].response;
    const checked=run(source,'restore',k,round,[...fields,peer]);
    assert.deepEqual(checked.recovered,transferred(book));
    return outcome(ready[i],challenge,answers[i].response,peer,checked,book);
  });
  const openings=pair((_,i)=>opening(frozen,issued,local[i],masks[i],review.reports[i]));
  return {issued,issue,book,answers,local,frozen,review,openings};
}

test('both standalone results equal the later transfer and reciprocal reports',()=>{
  const {issued,issue,book,answers,frozen,review,openings}=exercise();
  assert.equal(hash(book),'e44dc83bba594c58f04ce03cbab1d9233ddce78bae6e055bc6782f19af020f1b');
  assert.equal(hash(transferred(book)),'26f284621b935008b15aa9ce0d27849473a9a06b67efa0dcdb82831291417bbf');
  const result=compare(frozen,issued,issue,review,openings);
  assert.equal(result.beforeExchangeCommitmentsMatched,2);
  for(const [k,v] of Object.entries(result))if(k!=='issueFreezeReviewOrdered'&&
    k!=='beforeExchangeCommitmentsMatched')assert.equal(v,false);
  const paper=JSON.stringify(frozen);
  for(const row of frozen.pair)assert.deepEqual(Object.keys(row),['type','side','seal']);
  for(const s of [...answers.map(a=>a.response),...openings.map(x=>x.mask),
    ...book.posts.flatMap(p=>[p.ID,p.Body,p.Writer,p.token]),review.reports[0].result])
    assert(!paper.includes(s));
});

test('reject changes to either account, handoff, publication, activity or totals',()=>{
  const {book}=exercise();
  const edits=[
    x=>x.posts.pop(),x=>x.accounts.pop(),x=>x.posts.reverse(),x=>x.holders.reverse(),
    x=>x.checkedStorageHeights.reverse(),x=>x.transfers.pop(),x=>x.through++,
    x=>x.peerChecked=true,x=>x.publicFinality=true,x=>x.independentCustody=true,
    x=>x.pool.escrow='0',x=>x.issued='0',x=>x.withdrawn='1',x=>x.pool.totalStaked='-1',
    x=>x.holders[0][1]='0'+x.holders[0][1],x=>x.socialCounts.publish++,
    x=>x.posts[0].Writer=x.transfers.at(-1).To,x=>x.posts[0].likes++,x=>x.posts[0].Epoch='2',
    x=>x.transfers.at(-1).From=x.transfers.at(-1).To,x=>x.accounts[0].history.postRefs.pop(),
    x=>x.accounts[1].changes.at(-1).postIds.pop(),x=>x.accounts[1].changes.at(-2).Epoch='9',
    x=>x.accounts[1].history.incoming.pop(),x=>x.accounts[0].history.outgoing[0].charge='0',
    x=>x.accounts[0].history.outgoing[0].actorEpoch='4',x=>x.receiptCount--,
    ...[0,1].flatMap(i=>['Credit','Stake','Direct','Rewards','Pending'].map(
      k=>x=>x.accounts[i].changes.at(-1)[k]='1'))
  ];
  for(const edit of edits){
    const x=structuredClone(book);
    edit(x);
    assert.throws(()=>transferred(x),undefined,String(edit));
  }
  assert.equal(edits.length,37);
});

test('no seeing the other answer is needed to bind a local result',()=>{
  const {issued,issue,book,answers,local,frozen,review,openings}=exercise();
  const changed=structuredClone(book);
  changed.posts[0].Body+='.';
  const different=prepare(issued,issue.challenge,review.reports[0].arrival,answers[0],changed,openings[0].mask);
  assert.throws(()=>included(frozen,issued,different));
  assert.throws(()=>included(frozen,pin(80),local[0]));
  assert.throws(()=>prepare(issued,issue.challenge,review.reports[0].arrival,answers[1],book,pin(81)));
  assert.throws(()=>opening(frozen,issued,local[0],pin(82),review.reports[0]));
  assert.throws(()=>opening(frozen,issued,local[0],openings[0].mask,review.reports[1]));
  assert.throws(()=>freeze(issued,issue,frozen.pair,issue.at+200,100));
  assert.throws(()=>freeze(issued,issue,frozen.pair.slice().reverse(),issue.at+201,100));
  assert.throws(()=>freeze(issued,issue,frozen.pair,issue.at+201,0));
});

test('reject substitutions, role reuse, omissions and touching clock ranges',()=>{
  const {issued,issue,frozen,review,openings}=exercise();
  const edits=[
    x=>x.issue.previous=pin(88),x=>x.issue.salt=pin(89),x=>x.issue.challenge=pin(90),
    x=>x.review.previous=pin(91),x=>x.frozen.pair.reverse(),x=>x.frozen.pair.pop(),
    x=>x.frozen.pair[1].seal=pin(92),x=>x.frozen.pair[0].body='not permitted',
    x=>x.frozen.at--,x=>x.review.at--,x=>x.frozen.error=0,x=>x.openings.pop(),
    x=>x.openings.reverse(),x=>x.openings[0].mask=x.openings[1].mask,x=>x.openings[0].mask=pin(93),
    x=>x.openings[1].privateOutput=true,x=>x.review.reports[0].arrival.commitment=pin(94),
    x=>x.review.reports[0].received=pin(95),x=>x.review.reports[1].sent=pin(96),
    x=>x.review.reports.forEach(r=>r.result=pin(97)),
    x=>x.review.reports.forEach(r=>r.totals[8]--),x=>x.review.reports.reverse()
  ];
  for(const edit of edits){
    const x=structuredClone({frozen,issue,review,openings});
    edit(x);
    assert.throws(()=>compare(x.frozen,issued,x.issue,x.review,x.openings),undefined,String(edit));
  }
  assert.equal(edits.length,22);
});
