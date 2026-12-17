// Check the rebuilt social records against held execution views. Read-only.
// Never emit names, content, contract addresses, raw paths or exception bodies.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {input} from '../state/state.mjs';
import {timeline} from './activity.mjs';
import {flags} from './recover.mjs';

const digest=v=>createHash('sha256').update(JSON.stringify(v).replace(
  /[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex');

function compare([tip,binding,prior,control,...paths]){
  assert.equal(paths.length,3);
  const files=paths.map(p=>input(p));
  // Derive the timeline without access to the reference names.
  const heights=[7,13,17,19,20,25,97,98,99,169,170];
  const history=new Map(heights.map(n=>[n,timeline(files,{end:170,tip,binding},n)]));
  const held=JSON.parse(input(prior)),expected=JSON.parse(input(control));
  assert.equal(held.scope,'LOCAL_EELS_CANCUN_REPLAY');
  assert.equal(expected.scope,'LOCAL_TWO_EXECUTION_READERS');
  assert.equal(expected.terminalHash,tip);
  assert.equal(held.blocksSha256,expected.blocksSha256);
  assert.equal(held.nodesSha256,expected.nodesSha256);
  assert.deepEqual(held.views.map(v=>({height:v.height,sha256:digest(v)})),expected.accountViews);
  assert.deepEqual(held.views.map(v=>v.height),heights);
  let accountChecks=0,postChecks=0;
  for(const v of held.views){
    const view=history.get(v.height);
    const names=Object.entries(v.names);
    assert.equal(view.summary.names,names.length);
    assert.equal(view.summary.failedThroughPoint,v.reverted);
    let total=0;
    const incoming=[],outgoing=[];
    for(const [name,account] of names){
      const a=view.byName(name);
      assert.equal(a.token,account.tokenId);
      assert.equal(a.holderAtView,account.owner);
      assert.equal(a.epochAtView,account.Epoch);
      assert.equal(a.earnedDirect,account.Direct);
      assert.equal(a.credit,account.Credit);
      assert.equal(a.stake,account.Stake);
      assert.equal(a.rewards,account.Rewards);
      assert.equal(a.pending,account.Pending);
      accountChecks++;
      incoming.push(...a.incoming);
      outgoing.push(...a.outgoing.filter(e=>e.kind!=='publish'));
      const posts=view.find('@'+name);
      const expectedPosts=account.posts??[];
      assert.equal(posts.length,expectedPosts.length);
      for(const post of expectedPosts){
        const actual=posts.find(p=>p.ID===post.ID);
        for(const k of ['Writer','Epoch','Body','Sequence','Block'])assert.equal(actual[k],post[k]);
        assert.equal(actual.holderAtView,account.owner);
        assert.deepEqual(view.resolveBookmark(view.bookmark(post.ID)),{available:true,post:actual});
        total++;postChecks++;
      }
    }
    const order=(a,b)=>a.height-b.height||a.receiptIndex-b.receiptIndex;
    assert.deepEqual(incoming.sort(order),outgoing.sort(order));
    assert.equal(view.summary.counts.publish,total);
  }

  const last=history.get(170),seen=new Set();
  let follow=0;
  const acts=[];
  for(const key of Object.keys(held.views.at(-1).names)){
    const user=last.byName(key);
    for(const e of user.incoming){
      const id=e.blockHash+'/'+e.receiptIndex;
      assert(!seen.has(id));seen.add(id);
      if(e.kind==='follow'){
        assert(user.followers.includes(e.actor));
        const from=Object.keys(held.views.at(-1).names).find(name=>last.byName(name).token===e.actor);
        assert(last.byName(from).following.includes(user.token));
        assert.equal(e.post,null);
        follow++;continue;
      }
      const post=user.posts.find(p=>p.ID===e.post);
      if(e.recipientHolder!==post.Writer){
        assert.equal(post.token,user.token);
        assert(e.height>20&&post.Block<20);
        const old=history.get(19),next=history.get(20);
        const bookmark=old.bookmark(post.ID);
        assert.equal(old.resolveBookmark(bookmark).post.Writer,post.Writer);
        const moved=next.resolveBookmark(bookmark).post;
        assert.equal(moved.Writer,post.Writer);
        assert.equal(moved.holderAtView,e.recipientHolder);
        assert.equal(moved.epochAtView,e.recipientEpoch);
        assert(!next.byName(key).incoming.some(x=>x.blockHash===e.blockHash));
        acts.push(e);
      }
    }
  }
  assert.equal(follow,1);
  assert.deepEqual(acts.map(x=>x.kind).sort(),['like','recaw']);
  assert.equal(acts[0].post,acts[1].post);
  const unit=10n**18n;
  const total=field=>acts.reduce((sum,e)=>sum+BigInt(e[field]),0n);
  assert.equal(total('charge'),6000n*unit);
  assert.equal(total('charge'),total('direct')+total('pool'));
  assert.equal(total('direct'),3600n*unit);
  assert.equal(total('pool'),2400n*unit);
  // Cross-check the split against the recipient's cumulative accounting.
  // Subsequent spending can change current credit without changing totals.
  const name=Object.keys(held.views.at(-1).names).find(n=>last.byName(n).token===acts[0].recipient);
  const priorOwner=history.get(19).byName(name),recipient=history.get(20).byName(name);
  const later=last.byName(name);
  assert.notEqual(priorOwner.holderAtView,recipient.holderAtView);
  assert.equal(recipient.holderAtView,later.holderAtView);
  assert.equal(acts[0].recipient,acts[1].recipient);
  assert.equal(BigInt(later.earnedDirect)-BigInt(recipient.earnedDirect),total('direct'));
  assert.equal(BigInt(later.rewards)-BigInt(recipient.rewards),total('pool'));
  return {scope:'LOCAL_ACTIVITY_COMPARISON',selectedHeights:history.size,accountChecks,postChecks,
    counts:last.summary.counts,failedReceiptsExcluded:last.summary.failedThroughPoint,
    postWriterPreserved:true,creditToNewEpoch:true,postTransferLikeAndReCAW:{
      totalChargedTestCaw:'6000',directTestCaw:'3600',stakingPoolTestCaw:'2400'},
    recipientLifetimeDeltasMatched:true,incomingMatchesOutgoing:true,followBothDirections:true,noBuilderCalls:true,...flags};
}
try{console.log(JSON.stringify(compare(process.argv.slice(2)),null,2))}
catch{
  console.error('INCOMPLETE. Check the trial pins, retained history and previous execution results.');
  process.exitCode=2;
}
