import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {eth,address,paid,sha} from './roots.mjs';
import {budget} from './budget.mjs';
import {projection,rehearse,compareReturn} from './plan.mjs';
const {Wallet,Transaction,hexlify,keccak256}=eth;
const {CAW_PILOT_ARTIFACTS:fixture,CAW_PILOT_COSTS:dir}=process.env;
const runs=()=>[1,2,3].map(i=>JSON.parse(readFileSync(join(dir,'gas'+i+'.json'))));
const local={skip:fixture&&dir?false:'Set CAW_PILOT_ARTIFACTS and CAW_PILOT_COSTS to the local builds.'};
test('the public projection has no calldata, signing method or wallet',()=>{
  const x=projection(0);
  assert.equal(Object.keys(x).length,3);
  assert.ok(Object.values(x).every(eth.isAddress));
  assert.throws(()=>projection(-1));
  assert.notDeepEqual(x,projection(1));
});
test('cost envelopes keep the deployer separate and include both revert controls',local,()=>{
  const b=budget(runs());
  assert.equal(b.rows.length,29);
  assert.equal(b.costs.rejectionAllowance.limit,1000000);
  assert.ok(b.costs.sponsored.limit>b.costs.sponsored.measured);
  assert.equal(b.costs.threeWithFreshWallets.limit,b.costs.deployer.limit+3*b.costs.repeatAfterDeploy.limit);
  assert.equal(b.maximumApprovedWei,'0');
  for(const x of b.prices){
    assert.equal(BigInt(x.deployerRemainingWei)+BigInt(x.costWei.deployer.atLimits),paid);
    assert.equal(BigInt(x.costWei.deployer.atLimits),BigInt(b.costs.deployer.limit)*BigInt(x.weiPerGas));
  }
  const inputs=runs();
  inputs[0].rows[21].ok=true;
  assert.throws(()=>budget(inputs));
});
test('four exact creations round trip locally. Any different envelope or review stops',local,async()=>{
  const artifacts=JSON.parse(readFileSync(fixture));
  const dep=Wallet.createRandom(),actor=Wallet.createRandom();
  const pk=generateKeyPairSync('ml-dsa-65').publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const r={deployer:dep.address,participant:actor.address,start:0,actorNonce:7,
    limits:budget(runs()).rows.slice(0,4).map(x=>x.limit),fee:'1000000000',tip:'100000000',
    publicKey:hexlify(pk),domain:hexlify(randomBytes(32)),at:10000,until:10600,
    revision:'a'.repeat(40),sourceInventory:sha('local-only')};
  const {packet,digest}=rehearse(artifacts,r);
  assert.equal(packet.steps[3].immutables.keyHash,keccak256(pk));
  for(const [index,step] of packet.steps.entries()){
    const signer=index===3?actor:dep;
    const tx=Transaction.from(step.unsigned);
    assert.equal(tx.chainId,31337n);
    assert.equal(tx.unsignedHash,step.signingDigest);
    const raw=await signer.signTransaction(tx);
    const verify=(wire=raw,view=packet,config=r,now=r.until)=>compareReturn(artifacts,config,view,digest,index,wire,now);
    assert.deepEqual(verify(),{index,result:'PASS_WITHIN_SCOPE',scope:'SYNTHETIC_ONLY',broadcastEnabled:false});
    assert.throws(()=>verify(raw,packet,r,r.until+1));
    assert.throws(()=>verify(raw,packet,{...r,fee:'2000000000'}));
    assert.throws(()=>verify(raw,{...packet,revision:'b'.repeat(40)}));
    assert.throws(()=>verify(step.unsigned));
    assert.throws(()=>verify('not bytes'));
    assert.throws(()=>verify(raw+'00'));
    const different=await (index===3?dep:actor).signTransaction(tx);
    assert.throws(()=>verify(different));
    if(index!==2)continue;
    for(const patch of [{nonce:10},{gasLimit:32000},{maxFeePerGas:2000000000n},
      {maxPriorityFeePerGas:10n},{value:1},{data:'0x1234'},{chainId:31338},{to:actor.address},
      {accessList:[{address:dep.address,storageKeys:[]}]}]){
      const other=Transaction.from(tx.unsignedSerialized);
      Object.assign(other,patch);
      const bad=await signer.signTransaction(other);
      assert.throws(()=>verify(bad),/does not match/);
    }
  }
  for(const patch of [{deployer:eth.getAddress(address)},{participant:r.deployer},{domain:eth.ZeroHash},
    {approved:true},{start:-2},{tip:'0'},{tip:'4000000000'},{limits:[1,2,3,4]}])
    assert.throws(()=>rehearse(artifacts,{...r,...patch}));
});
