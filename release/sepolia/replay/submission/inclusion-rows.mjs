// Offline fixture loader. The digests identify the specific measurements,
// not a trustworthy chain. No receipt or transaction bytes supplied by a
// carrier, operator, saved review or URL are interpreted here.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

export const books=Object.freeze({
  'replay.json':'15896c760730b0fcff5c038f42a58f95586f11075396e8859fbfee6d4892c9cd',
  'wallet-delivery.local.json':'78df4adc3d6d5ad053069b7a86dad5ca8b7f40466bf358197128b316494eab0f',
  'outage.json':'d2a8e37a891200db83604d43ce5989dade149bb5d2d3feb8089a40dcc7fdfe61',
  'carrier.local.json':'479e8cb676ecb485d9e0eb92c3ffd9fd9de6d2c3faeb7e83b944e283d636373f',
});
const paid='5000000000000000000000';
const axes=['original','deadline-minus-one','deadline','deadline-plus-one'];
const toUnits=n=>BigInt(n);
const plus=(a,b)=>String(toUnits(a)+toUnits(b));
const minus=(a,b)=>String(toUnits(a)-toUnits(b));

// A second arithmetic check specific to this local three-name scenario.
// The two eligible weights are 1 and 2. This says nothing about other pools.
function cost(before){
  assert.deepEqual(before.Stakes,['0','1','2']);
  assert.equal(before.Total,before.Credits.reduce(plus,'0'));
  const shares=[1n,2n].map(n=>String(toUnits(paid)*n/3n));
  const recipients=shares.map((atoms,i)=>({
    nameId:i+2,holder:before.Owners[i+1],period:before.Epochs[i+1],atoms,
    alsoHoldsChargedName:before.Owners[i+1]===before.Owners[0]
  }));
  return {fromId:1,atoms:paid,recipients,dust:minus(paid,shares.reduce(plus))};
}
function apply(before,price){
  const b=structuredClone(before);
  b.Credits[0]=minus(b.Credits[0],price.atoms);
  assert(toUnits(b.Credits[0])>=0n);
  for(const r of price.recipients)b.Credits[r.nameId-1]=plus(b.Credits[r.nameId-1],r.atoms);
  b.Messages=plus(b.Messages,1);
  b.Nonces[0]=plus(b.Nonces[0],1);
  b.Dust=plus(b.Dust,price.dust);
  b.Total=minus(b.Total,price.dust);
  return b;
}
function envelope(e){
  return {transaction:e.AttemptHash,payer:e.NativePayer,capWei:e.MaxNativeWei,
    nativeNonce:e.Native?.EnvelopeNonce??null};
}
function effect(e){
  const charged=e.Outcome==='SETTLED',before=e.Before,price=cost(before);
  assert(charged||e.Outcome==='REVERTED');
  if(charged){
    assert(e.InclusionTime>=e.Terms.ValidAfter&&e.InclusionTime<e.Terms.Deadline);
    assert.equal(before.Epochs[0],e.Terms.OwnerEpoch);
    assert.equal(before.Nonces[0],e.Terms.ActionNonce);
  }
  const expected=charged?apply(before,price):before;
  assert.deepEqual(e.After,expected);
  assert.deepEqual([e.TestCharge,e.ToID2,e.ToID3,e.Dust],
    charged?[price.atoms,...price.recipients.map(r=>r.atoms),price.dust]:['0','0','0','0']);
  assert(toUnits(e.NativeWei)>0n&&toUnits(e.NativeWei)<=toUnits(e.MaxNativeWei));
  if(e.Native){
    const n=e.Native,copy=structuredClone(n.Before);
    assert.equal(e.NativeWei,String(toUnits(n.PriceWei)*toUnits(e.GasUsed)));
    const actor=copy.find(a=>a.Address===e.NativePayer);
    assert(actor&&actor.Nonce===n.EnvelopeNonce);
    actor.Wei=minus(actor.Wei,e.NativeWei);
    assert(toUnits(actor.Wei)>=0n);
    actor.Nonce=plus(actor.Nonce,1);
    assert.deepEqual(copy,n.After);
  }
  return {transaction:e.AttemptHash,at:e.InclusionTime,outcome:e.Outcome,
    chargeAtoms:e.TestCharge,creditedAtoms:[e.ToID2,e.ToID3],dustAtoms:e.Dust,
    gas:e.GasUsed,paidWei:e.NativeWei,after:expected,nativeAfter:e.Native?.After??null};
}
function review(e,chain,target,archive,kind,payers){
  assert.equal(e.Terms.Action,'post from ID 1');
  assert.equal(chain,31337);
  return {archive,chain,target,kind,scope:'One local post only',terms:e.Terms,
    deadlineExclusive:true,calldata:e.CalldataHash,existing:e.Before,quoted:cost(e.Before),
    nativeBefore:e.Native?.Before??null,payers};
}
function wallets(replay,measured,tasks){
  const w=replay.Wallet;
  assert.equal(w.ExactReceipts,42);
  assert.equal(w.Transactions,43);
  assert.equal(w.ZipSHA256,measured.archive);
  assert.equal(measured.executions,56);
  assert.equal(measured.repeatedEnvelopesRejected,56);
  assert.equal(w.Posts.length,14);
  for(const post of w.Posts){
    const row=measured.tests.find(x=>x.case===post.Label);
    assert.equal(row.call,post.CalldataHash);
    assert.equal(row.payer,post.NativePayer.toLowerCase());
    assert.equal(row.maxWei,post.MaxNativeWei);
    assert.equal(row.creditBefore,post.Before.Credits[0]);
    assert.equal(row.creditAfter,post.After.Credits[0]);
    assert.deepEqual(row.applied,[post.TestCharge,post.ToID2,post.ToID3,post.Dust]);
    const scope=review(post,31337,'0x3d0a43ff23d9d05f9a01d99947551a5e3756396b',w.ZipSHA256,
      row.wallet,[envelope(post)]);
    for(const [i,axis] of axes.entries()){
      const t=row.cases[i],at=i===0?post.InclusionTime:post.Terms.Deadline+i-2;
      if(i<2){
        assert.equal(t.outcome,post.Outcome);
        assert.equal(t.wei,post.NativeWei);
        assert.equal(t.gas,post.GasUsed);
      }else{
        assert.equal(t.outcome,'REVERTED');
        assert.equal(t.decision,'REVIEW_AGAIN');
      }
      const observed=i<2?post:{...post,Outcome:t.outcome,NativeWei:t.wei,GasUsed:t.gas,
        TestCharge:'0',ToID2:'0',ToID3:'0',Dust:'0',After:post.Before};
      const item=effect({...observed,InclusionTime:at});
      tasks.set('wallet/'+row.index+'/'+axis,{scope,observation:axis,policy:t.decision,
        rows:[item],earliest:post.InclusionTime,duplicate:'REJECTED_OLD_NATIVE_NONCE'});
    }
  }
}
function races(replay,interruption,carriers,tasks){
  const paths=interruption.Paths,trial=paths[0].Disclosure,primary=trial.Estimate;
  assert.equal(paths.length,2);
  assert.equal(trial.Fixture,replay.Relay.ZipSHA256);
  const payers=paths.map(p=>envelope(p.Disclosure.Estimate));
  assert.notEqual(payers[0].payer,payers[1].payer);
  assert.notEqual(payers[0].transaction,payers[1].transaction);
  const scope=review(primary,trial.Chain,trial.Target,trial.Fixture,'two different payers',payers);
  for(const {Disclosure:d,Outcomes:list} of paths){
    assert.equal(list.length,2);
    assert.deepEqual(d.Estimate,list[0]);
    assert.equal(list[0].Outcome,'SETTLED');
    assert.equal(list[1].Outcome,'REVERTED');
    assert.deepEqual(primary.Before,list[0].Before);
    assert.deepEqual(list[0].After,list[1].Before);
    assert.deepEqual(primary.Native.Before,list[0].Native.Before);
    assert.deepEqual(list[0].Native.After,list[1].Native.Before);
    const rows=list.map((e,i)=>{
      assert.equal(e.CalldataHash,primary.CalldataHash);
      assert.deepEqual(e.Terms,primary.Terms);
      assert.deepEqual(envelope(e),payers.find(p=>p.transaction===e.AttemptHash));
      assert.equal(e.Position,i);
      return effect(e);
    });
    const winner=carriers.comparison.find(x=>x.transaction===list[0].AttemptHash);
    assert.equal(winner.payer,list[0].NativePayer.toLowerCase());
    assert.equal(winner.duplicate,'REJECTED_OLD_NATIVE_NONCE');
    assert.equal(winner.seconds[0].gas,rows[0].gas);
    assert.equal(winner.seconds[0].wei,rows[0].paidWei);
    tasks.set('race/'+d.Route,{scope,rows,earliest:primary.InclusionTime,
      observation:'payer order '+d.Route+' first',policy:'SEPARATE_SPENDING_CHOICES',
      duplicate:'DIFFERENT_PAYER_CAN_BE_CHARGED'});
  }
}
export function evidence(read){
  function named(name){
    const raw=read(name);
    assert(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=131072,'local bytes');
    assert.equal(createHash('sha256').update(raw).digest('hex'),books[name],'measurement pin');
    return JSON.parse(raw.toString('utf8'));
  }
  const replay=named('replay.json'),tasks=new Map();
  wallets(replay,named('wallet-delivery.local.json'),tasks);
  races(replay,named('outage.json'),named('carrier.local.json'),tasks);
  assert.equal(tasks.size,58);
  return tasks;
}
