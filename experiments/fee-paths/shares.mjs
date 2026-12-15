// The current trial is exercised without any change to bytecode. An
// alternative payout is explicitly arithmetic, never an observed transfer.
import assert from 'node:assert/strict';
import {eth} from '../../release/sepolia/pilot/roots.mjs';
import {social,rejectText} from './client.mjs';
import {units,charges,quote,split,firstPost,alternatives} from './compare.mjs';
const {ZeroHash,id,getAddress}=eth;
const sum=xs=>xs.reduce((a,b)=>a+b,0n);
const order=(a,b)=>BigInt(a)<BigInt(b)?-1:1;
const ops=['deposit','withdraw','stake','unstake','publish','like','recaw','follow'];
export async function shares({actors,token,registry,ledger,views,mine,branch}){
  const [author,payer,third,buyer]=actors;
  const holders=[author,payer,payer,third];
  const names=['redstart','blackcap','warblerx','bluejayx'];
  const keys=names.map(id),[A,B,S,D]=keys,pair=[B,S].sort(order);
  const refusals=[];
  async function command(signer,op,k,amount,{epoch=1,target=ZeroHash,recipient=0,body='',witness}={}){
    const call=[ops.indexOf(op),k,epoch,amount,target,recipient,body];
    const v=ledger.connect(signer);
    return witness? [v.executeWithNames,[call,witness]] : [v.execute,[call]];
  }
  async function act(...params){
    const [fn,args]=await command(...params);
    const logs=await mine(fn(...args));
    return logs.filter(l=>getAddress(l.address)===ledger.target).map(l=>ledger.interface.parseLog(l)).filter(Boolean);
  }
  function one(events,label){
    const found=events.filter(e=>e.name===label);
    assert.equal(found.length,1,label);
    return [...found[0].args];
  }
  for(const person of [author,payer,third])await mine(token.connect(person).claim());
  for(const [i,name] of names.entries()){
    const holder=holders[i],t=token.connect(holder);
    await mine(t.approve(registry.target,quote(name)));
    await mine(registry.connect(holder).register(name));
    await mine(t.approve(ledger.target,units(100000)));
    await act(holder,'deposit',keys[i],units(100000));
  }
  const view=async provider=>{
    const v=ledger.connect(provider),r=registry.connect(provider),t=token.connect(provider);
    const [rows,credit,stake,reserve,counter,follow,cash]=await Promise.all([
      Promise.all(keys.map(async key=>{
        const [[owner,epoch],available,locked,direct,earned]=await Promise.all([
          r.authority(key),v.credit(key),v.stake(key),v.directEarned(key),v.stakingEarned(key)]);
        return {owner,epoch,available,locked,direct,earned};
      })),v.totalCredit(),v.totalStake(),t.balanceOf(v.target),v.sequence(),v.following(B,A),
      Promise.all([author,payer,third,buyer].map(p=>t.balanceOf(p.address)))]);
    assert.equal(credit,sum(rows.map(x=>x.available)));
    assert.equal(stake,sum(rows.map(x=>x.locked)));
    assert.equal(reserve,credit+stake);
    return {rows,credit,stake,reserve,counter,follow,cash};
  };
  async function snapshot(){
    const [a,b]=await Promise.all(views.map(view));
    assert.deepEqual(a,b);
    return a;
  }
  async function denied(rule,...params){
    const [fn,args]=await command(...params);
    const before=await snapshot();
    await assert.rejects(fn.staticCall(...args),e=>e.reason===rule);
    await mine(fn(...args,{gasLimit:3000000}),0);
    assert.deepEqual(await snapshot(),before);
    refusals.push(rule);
  }
  const stake=(person,k,n)=>act(person,'stake',k,units(n));
  const post=(person,k,body='At the tide line',witness)=>act(person,'publish',k,charges.publish.gross,{body,witness});
  const move=async (person,next,key)=>mine(registry.connect(person)['safeTransferFrom(address,address,uint256)'](
    person.address,next.address,key));
  const exact=await snapshot();
  assert.equal(exact.reserve,units(400000));
  const availability=await branch(async()=>{
    const detail={body:'Before the first stake'};
    await denied('NO_ELIGIBLE_STAKE',author,'publish',A,charges.publish.gross,detail);
    const cash=await token.balanceOf(author.address);
    await act(author,'withdraw',A,units(7));
    assert.equal(await token.balanceOf(author.address),cash+units(7));
    await stake(author,A,1);
    await denied('NO_ELIGIBLE_STAKE',author,'publish',A,charges.publish.gross,detail);
    await post(third,D);
    const paid=await snapshot();
    assert.equal(paid.rows[0].earned,charges.publish.gross);
    assert.equal(paid.rows[3].locked,0n);
    return {emptyRefused:true,selfOnlyRefused:true,unlockedWithdrawal:units(7),
      authorStakeNeeded:false,firstBeneficiary:paid.rows[0].earned,options:firstPost()};
  });
  const text=await branch(async()=>{
    await stake(third,D,1);
    const charge=charges.publish.gross;
    const combined='درود، CAW · Hola, Japón · こんにちは 🐦‍⬛';
    const link='https://example.invalid/'.padEnd(420,'x');
    const valid=['a',link,'🪶'.repeat(420),'e\u0301'.repeat(210),'é'.repeat(420),
      combined.padEnd(combined.length+420-[...combined].length,'س')];
    const cases=[];
    assert.notEqual(social('publish',names[1],{body:'é'}),social('publish',names[1],{body:'e\u0301'}));
    for(const body of valid){
      const digest=social('publish',names[1],{body});
      const before=await snapshot();
      const [key,authorID,by,epoch,observed]=one(await post(payer,B,body),'Publish');
      assert.deepEqual([authorID,by,epoch,observed],[BigInt(B),payer.address,1n,body]);
      const after=await snapshot();
      assert.equal(after.counter,before.counter+1n);
      assert.equal(after.rows[3].earned-before.rows[3].earned,charge);
      assert.equal(before.rows[1].available-after.rows[1].available,charge);
      assert.deepEqual([...(await ledger.authors(key))],[authorID,by,epoch]);
      cases.push({scalars:[...body].length,bytes:Buffer.byteLength(body),content:id(observed),fixtureDigest:digest});
    }
    const invalid=['','z'.repeat(421),link+'x','🪶'.repeat(421),'e\u0301'.repeat(210)+'e',valid.at(-1)+'ی'];
    for(const body of invalid){
      rejectText(names[1],body);
      await denied('TEXT_LENGTH',payer,'publish',B,charge,{body});
    }
    rejectText(names[1],'\ud800');
    rejectText(names[1],'\udfff');
    for(const delta of [-1n,1n])await denied('POST_FEE',payer,'publish',B,charge+delta,{body:'x'});
    return {unchanged:cases,refused:invalid.map(s=>[[...s].length,Buffer.byteLength(s)]),
      unpairedSurrogatesBrowserOnly:2,normalizationApplied:false};
  });
  const allocation=[];
  for(const reversed of [false,true]){
    allocation.push(await branch(async()=>{
      const members=[[author,A,1],[third,D,2]];
      if(reversed)members.reverse();
      for(const m of members)await stake(...m);
      const left=units(members[0][2]),right=units(members[1][2]);
      const accrued=[0n,0n],steps=[];
      let prior;
      for(let i=0;i<3;i++){
        const events=await post(payer,B,'Night '+(i+1));
        assert.deepEqual(one(events,'PoolReward'),[charges.publish.pool,left+right]);
        const {shares:piece,next}=split(charges.publish.pool,left,right,prior);
        for(const j of [0,1])accrued[j]+=piece[j];
        prior=next;
        const {rows}=await snapshot(),earned=[rows[0].earned,rows[3].earned];
        assert.deepEqual(earned,reversed?[accrued[1],accrued[0]]:accrued);
        assert.equal(sum(earned),BigInt(i+1)*charges.publish.gross);
        steps.push(earned);
      }
      assert.deepEqual(steps[2],[units(5000),units(10000)]);
      await act(author,'unstake',A,units(1));
      await post(payer,B,'After the first stake exits');
      const paid=await snapshot();
      assert.equal(paid.rows[0].earned,units(5000));
      assert.equal(paid.rows[3].earned,units(15000));
      return {order:reversed?['other','writer']:['writer','other'],steps,
        afterExit:[paid.rows[0].earned,paid.rows[3].earned]};
    }));
  }
  const forced=await branch(async()=>{
    await stake(author,A,1);
    await stake(third,D,2);
    const initial=await snapshot(),steps=[];
    for(let i=0;i<3;i++){
      await post(payer,B,'Night '+(i+1));
      await act(author,'withdraw',A,1n);
      const {rows,cash}=await snapshot();
      steps.push([rows[0].earned,rows[3].earned]);
      assert.equal(cash[0]-initial.cash[0],BigInt(i+1));
      assert.equal(rows[0].available,initial.rows[0].available+rows[0].earned-BigInt(i+1));
    }
    assert.deepEqual(steps,allocation[0].steps);
    return {settledAfterEachPost:true,unitsWithdrawn:3,steps};
  });
  assert.equal(allocation[1].steps[0][0]-allocation[0].steps[0][0],1n);
  assert.deepEqual(await snapshot(),exact);

  const changing=await branch(async()=>{
    await stake(author,A,1);
    await stake(payer,B,1);
    await stake(third,D,2);
    // Removing the paying stake for each post and restoring it changes
    // the root weights, so the previous residue is discarded each time.
    const perPost=split(charges.publish.pool,units(1),units(2)).shares,steps=[];
    for(let i=0;i<3;i++){
      await post(payer,B,'Night '+(i+1));
      const {rows}=await snapshot();
      assert.equal(rows[1].earned,0n);
      const earned=[rows[0].earned,rows[3].earned];
      assert.deepEqual(earned,perPost.map(v=>BigInt(i+1)*v));
      assert.equal(sum(earned),BigInt(i+1)*charges.publish.gross);
      steps.push(earned);
    }
    const difference=steps.at(-1).map((n,i)=>n-allocation[0].steps.at(-1)[i]);
    assert.deepEqual(difference,[-2n,2n]);
    return {payerAlsoStakes:true,steps,difference};
  });
  const multi=await branch(async()=>{
    await stake(payer,B,2);
    await stake(payer,S,6);
    const detail={body:'Only my other name'};
    await denied('NO_ELIGIBLE_STAKE',payer,'publish',B,charges.publish.gross,detail);
    await denied('NO_ELIGIBLE_STAKE',payer,'publish',B,charges.publish.gross,{...detail,witness:pair});
    await stake(third,D,3);
    for(const [reason,witness] of [['OWNED_COUNT',[B]],['OWNED_ORDER',[B,B]],
      ['OWNED_ORDER',[...pair].reverse()],['OWNED_NAME',[A,B].sort(order)]]){
      await denied(reason,payer,'publish',B,charges.publish.gross,{...detail,witness});
    }
    await post(payer,B,'Direct list');
    await post(payer,B,'Checked list',pair);
    const paid=await snapshot();
    assert.equal(paid.rows[1].earned+paid.rows[2].earned,0n);
    assert.equal(paid.rows[3].earned,units(10000));
    // Transfer the sibling to a different address. Its stake now counts.
    await move(payer,buyer,S);
    await denied('OWNED_COUNT',payer,'publish',B,charges.publish.gross,{...detail,witness:pair});
    await post(payer,B,'Recomputed list',[B]);
    const later=await snapshot();
    assert.equal(later.rows[2].owner,buyer.address);
    assert.equal(later.rows[2].epoch,2n);
    assert.ok(later.rows[2].earned>0n);
    assert.equal(later.rows[2].earned+later.rows[3].earned,units(15000));
    return {beforeMove:paid.rows.map(x=>x.earned),afterMove:later.rows.map(x=>x.earned),
      siblingEpoch:later.rows[2].epoch,eligibility:'address only',independentPersonEstablished:false};
  });
  const sale=await branch(async()=>{
    // This is a transfer, with no sale price. Only attribution and account
    // rights are under test. The author and another party stake 1:3.
    await stake(author,A,1);
    await stake(third,D,3);
    const [postID]=one(await post(author,A,'Under the eaves'),'Publish');
    await stake(payer,B,2);
    await stake(payer,S,6);
    const start=await snapshot();
    const link={target:A,recipient:1,witness:pair};
    social('follow',names[1],{target:names[0],targetEpoch:'1'});
    for(const delta of [-1n,1n])await denied('FOLLOW',payer,'follow',B,charges.follow.gross+delta,link);
    const follow=await act(payer,'follow',B,charges.follow.gross,link);
    assert.deepEqual(one(follow,'Paid'),[BigInt(A),charges.follow.direct,false]);
    assert.deepEqual(one(follow,'PoolReward'),[charges.follow.pool,units(4)]);
    const saleState=await snapshot();
    assert.equal(saleState.follow,true);
    assert.equal(saleState.rows[0].available-start.rows[0].available,units(25500));
    assert.equal(saleState.rows[3].available-start.rows[3].available,units(4500));
    await move(author,buyer,A);
    const owned=await snapshot();
    assert.equal(owned.follow,true);
    assert.equal(owned.rows[0].owner,buyer.address);
    assert.equal(owned.rows[0].epoch,2n);
    const updated=structuredClone(saleState);
    updated.rows[0].owner=buyer.address;
    updated.rows[0].epoch=2n;
    assert.deepEqual(owned,updated);
    await denied('FOLLOW',payer,'follow',B,charges.follow.gross,{...link,recipient:2});
    await denied('OWNER_EPOCH',author,'withdraw',A,units(1),{epoch:2});
    // Even a partial direct credit cannot survive an empty eligible pool.
    await branch(async()=>{
      await act(buyer,'unstake',A,units(1),{epoch:2});
      await act(third,'unstake',D,units(3));
      for(const op of ['like','recaw']){
        await denied('NO_ELIGIBLE_STAKE',payer,op,B,charges[op].gross,{target:postID,recipient:2,witness:pair});
      }
      assert.equal(await ledger.liked(B,postID),false);
      assert.equal(await ledger.reposted(B,postID),false);
    });
    const routes=[];
    for(const op of ['like','recaw']){
      const {gross,direct,pool}=charges[op];
      const params={target:postID,recipient:2,...(op==='like'?{witness:pair}:{})};
      await denied('TARGET_OWNER_EPOCH',payer,op,B,gross,{...params,recipient:1});
      social(op,names[1],{target:postID,targetEpoch:'2'});
      for(const delta of [-1n,1n])await denied(op==='like'?'LIKE':'RECAW',payer,op,B,gross+delta,params);
      const before=await snapshot(),events=await act(payer,op,B,gross,params),after=await snapshot();
      const [verified,...modeled]=alternatives(op);
      const delta=after.rows.map((x,i)=>x.available-before.rows[i].available);
      assert.deepEqual(delta,[verified.currentName,-gross,0n,verified.otherStakeShare]);
      assert.deepEqual(one(events,'Paid'),[BigInt(A),direct,false]);
      assert.deepEqual(one(events,'PoolReward'),[pool,units(4)]);
      assert.equal(after.rows[0].direct-before.rows[0].direct,direct);
      assert.equal(after.rows[0].earned-before.rows[0].earned,verified.authorStakeShare);
      assert.deepEqual(after.cash,before.cash);
      assert.equal(after.reserve,before.reserve);
      for(const provider of views){
        const v=ledger.connect(provider);
        assert.deepEqual([...(await v.authors(postID))],[BigInt(A),author.address,1n]);
        assert.equal(await v[op==='like'?'liked':'reposted'](B,postID),true);
      }
      await denied(op==='like'?'LIKE':'RECAW',payer,op,B,gross,params);
      routes.push({op,initialWriterEpoch:1,receivingEpoch:2,
        observed:{...verified,scope:'LOCAL_EVM',delta},counterfactuals:modeled});
    }
    const end=await snapshot();
    const row=end.rows[0],outgoing=row.available+row.locked;
    assert.equal(row.direct,units(27600));
    assert.equal(row.earned,units(2100));
    assert.equal(outgoing,units(124700));
    await act(buyer,'unstake',A,row.locked,{epoch:2});
    await act(buyer,'withdraw',A,outgoing,{epoch:2});
    const done=await snapshot();
    assert.equal(done.cash[3]-end.cash[3],outgoing);
    assert.equal(done.cash[0],start.cash[0]);
    assert.equal(done.rows[0].direct,row.direct);
    assert.equal(done.rows[0].earned,row.earned);
    assert.equal(done.rows[0].available+done.rows[0].locked,0n);
    assert.equal(done.follow,true);
    const payerMoved=await branch(async()=>{
      const next=actors[5];
      await move(payer,next,B);
      const now=await snapshot();
      assert.equal(now.rows[1].owner,next.address);
      assert.equal(now.rows[1].epoch,2n);
      assert.equal(now.follow,true);
      await denied('FOLLOW',next,'follow',B,charges.follow.gross,{target:A,epoch:2,recipient:2,witness:[B]});
      for(const op of ['like','recaw']){
        await denied(op==='like'?'LIKE':'RECAW',next,op,B,charges[op].gross,
          {target:postID,epoch:2,recipient:2,witness:[B]});
      }
      return {bothEpochs:2,followRetained:true,repeatChargesRefused:3};
    });
    return {payerMoved,transferPriceTested:false,retainedFollow:true,followTarget:units(25500),followOther:units(4500),
      duplicateCharges:0,emptyPoolDirectDebits:0,routes,linkedWithdrawal:outgoing,
      historyCounters:[row.direct,row.earned],formerWriterWalletDelta:done.cash[0]-start.cash[0]};
  });
  assert.deepEqual(await snapshot(),exact);
  return {availability,allocation,forced,changing,text,multi,transfer:sale,refusals};
}
