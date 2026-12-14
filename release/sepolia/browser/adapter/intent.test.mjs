import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {AbiCoder, Interface, MaxUint256, ZeroAddress, ZeroHash, id, keccak256, parseEther} from 'ethers';
import {buildIntent,packIntent} from './intent.mjs';

// Compare against the compiler's ABI, not the browser's interface fragments.
// Placeholder bytes exercise packing only. Signature verification belongs to
// the wallet contract and relay rehearsal.
const reviewed=JSON.parse(readFileSync(new URL('../../review/contracts.json',import.meta.url)));
const abi=new Interface(reviewed.contracts.FundedWallet.abi);
const address=n=>'0x'+String(n).repeat(40);
const publicKey='0x'+'af'.repeat(1952),signature='0x'+'bc'.repeat(3309);
const record={chainId:11155111,deploymentDomain:id('trial'),keyHash:keccak256(publicKey),contracts:{
  TestCaw:{address:address(1)},CawUsernameRegistration:{address:address(2)},
  FundedNames:{address:address(3)},FundedWallet:{address:address(4)}
}};
const units=n=>String(parseEther(String(n)));
const base={name:'nightjar',nonce:'0',start:'1900000000',end:'1900000900'};
const register={...base,op:'register',fee:units(1000000)};
const move={...base,op:'move',epoch:'2',recipient:address(5)};
const submit={...base,epoch:'2',op:'publish',amount:units(5000),body:'Moon 🌙'};
const follow={...base,epoch:'2',op:'follow',amount:units(30000),target:'daybreak',targetEpoch:'3'};
const post=id('published post');
const coder=AbiCoder.defaultAbiCoder();
const schema=id('FundedNameTrialV1(bytes32 domain,uint256 chainId,address wallet,address registry,address ledger,address token,uint256 nonce,bytes32 operationHash,uint256 validAfter,uint256 deadline)');
const key=id(base.name);
const fixtures=[
  [register,'register',[base.name,units(1000000)]],
  [move,'move',[key,2,address(5)]],
  ...['deposit','withdraw','stake','unstake'].map((op,n)=>[
    {...base,epoch:'2',op,amount:'1'},'execute',[[n,key,2,1,ZeroHash,0,'']]]),
  [submit,'execute',[[4,key,2,units(5000),ZeroHash,0,submit.body]]],
  [{...follow,op:'like',amount:units(2000),target:post},'execute',[[5,key,2,units(2000),post,3,'']]],
  [{...follow,op:'recaw',amount:units(4000),target:post},'execute',[[6,key,2,units(4000),post,3,'']]],
  [follow,'execute',[[7,key,2,units(30000),id('daybreak'),3,'']]]
];

for(const [request,method,expected] of fixtures){
  test(request.op+' binds the reviewed ABI, calldata and exact wallet digest',()=>{
    const {digest,summary}=buildIntent(record,request);
    const fn=abi.getFunction(method);
    const operation=keccak256(coder.encode(['bytes4',...fn.inputs.slice(0,-4)],[fn.selector,...expected]));
    assert.equal(digest,keccak256(coder.encode(
      ['bytes32','bytes32','uint256','address','address','address','address','uint256','bytes32','uint256','uint256'],
      [schema,id('trial'),11155111,address(4),address(2),address(3),address(1),0,operation,1900000000,1900000900])));
    assert.deepEqual(packIntent(record,request,publicKey,signature),{
      to:address(4),data:abi.encodeFunctionData(method,[...expected,1900000000,1900000900,publicKey,signature]),value:'0x0'
    });
    const text=summary.join('\n');
    for(const detail of [base.name,address(4),base.start,base.end,'Sepolia','gas',
      request.target,request.recipient,request.body].filter(Boolean))assert.ok(text.includes(detail),detail);
  });
}

test('all registration tiers and approved social splits use exact wei',()=>{
  const fees=[1000000000000,240000000000,60000000000,6000000000,200000000,20000000,10000000,1000000,1000000];
  fees.forEach((price,i)=>{
    const request={...register,name:'n'.repeat(i+1),fee:units(price)};
    buildIntent(record,request);
    assert.throws(()=>buildIntent(record,{...request,fee:String(BigInt(request.fee)-1n)}),/price/);
  });
  for(const [request] of fixtures.slice(6)){
    assert.throws(()=>buildIntent(record,{...request,amount:String(BigInt(request.amount)+1n)}),/price/);
  }
  const lines=buildIntent(record,follow).summary.join(' ');
  for(const amount of ['30000','24000','6000'])assert.ok(lines.includes(amount+' tCAW'));
});

test('chain, key commitment, domain and each deployment address matter',()=>{
  const digest=buildIntent(record,move).digest;
  for(const role of Object.keys(record.contracts)){
    const other=structuredClone(record);
    other.contracts[role].address=address(8);
    assert.notEqual(buildIntent(other,move).digest,digest);
    other.contracts[role].address=ZeroAddress;
    assert.throws(()=>buildIntent(other,move));
  }
  assert.notEqual(buildIntent({...record,deploymentDomain:id('different')},move).digest,digest);
  for(const patch of [{chainId:1},{chainId:'11155111'},{deploymentDomain:ZeroHash},{keyHash:ZeroHash}]){
    assert.throws(()=>buildIntent({...record,...patch},move));
  }
  assert.throws(()=>packIntent({...record,keyHash:id('wrong')},move,publicKey,signature),/key/);
  assert.throws(()=>packIntent(record,move,publicKey.slice(2),signature),/key/);
  assert.throws(()=>packIntent(record,move,publicKey,signature+'00'),/signature/);
});

test('inclusive one-day limit, nonce, epoch and recipient binding',()=>{
  const digest=buildIntent(record,move).digest;
  buildIntent(record,{...move,end:'1900086400'});
  buildIntent(record,{...move,end:base.start});
  for(const patch of [{end:'1900086401'},{end:'1899999999'},{nonce:'00'},{nonce:0},
    {start:'1e9'},{epoch:'0'},{nonce:String(MaxUint256+1n)},{recipient:ZeroAddress},
    {recipient:address(4)},{name:'NightJar'},{data:'0x'},{amount:'0'},{body:''}]){
    assert.throws(()=>buildIntent(record,{...move,...patch}));
  }
  for(const patch of [{nonce:'1'},{epoch:'3'},{name:'nightowl'},{recipient:address(6)},
    {start:'1899999999'},{end:'1900000901'}]){
    assert.notEqual(buildIntent(record,{...move,...patch}).digest,digest);
  }
});

test('text and target constraints match the funded ledger',()=>{
  buildIntent(record,{...submit,body:'🌙'.repeat(420)});
  for(const body of ['','a'.repeat(421),'\ud800','\udcff'])assert.throws(()=>buildIntent(record,{...submit,body}));
  assert.notEqual(buildIntent(record,submit).digest,buildIntent(record,{...submit,body:'Moon'}).digest);
  for(const patch of [{target:base.name},{target:'Bad Name'},{targetEpoch:'0'},{op:'unknown'},{amount:'0'}]){
    assert.throws(()=>buildIntent(record,{...follow,...patch}));
  }
  assert.throws(()=>buildIntent(record,{...follow,op:'like',amount:units(2000),target:ZeroHash}));
  assert.notEqual(buildIntent(record,follow).digest,buildIntent(record,{...follow,targetEpoch:'4'}).digest);
});
