// Read-only. No RPC transport, no wallet and no signed messages.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Interface,ZeroAddress,id,parseEther,toBeHex} from 'ethers';
import {paymentInfo as actionInfo,prepareAction} from './funded-actions.mjs';
import {copy,typedName,amountText,localeFor,splitText,reviewLines,explainError} from './payment-terms.mjs';

const address=n=>'0x'+String(n).repeat(40);
const [sender,payee,registry,ledger,token]=[1,2,3,4,5].map(address);
const config={registry,token,actions:{funded:ledger}};
const blockHash=id('reviewed block');
const units=n=>parseEther(String(n));
const reader=new Interface([
  'function lookup(string) view returns (uint256,address)',
  'function authority(uint256) view returns (address,uint256)',
  'function balanceOf(address) view returns(uint256)',
  'function allowance(address,address) view returns(uint256)',
  ...['stake','credit','directEarned','stakingEarned'].map(k=>'function '+k+'(uint256) view returns(uint256)')
]);

function fixture({who=payee,authority=who,credit=units(42000),allowance=0n}={}){
  const calls=[];
  return {calls,async send(method,args){
    if(method==='eth_getBlockByNumber'){
      assert.deepEqual(args,['latest',false]);
      return {hash:blockHash,number:'0x2'};
    }
    assert.equal(method,'eth_call');
    const [tx,at]=args;
    assert.deepEqual(at,{blockHash,requireCanonical:true});
    const {data,to}=tx;
    if(tx.from){
      assert.equal(tx.from,sender);
      assert([ledger,token].includes(to));
      calls.push('simulate');
      return '0x';
    }
    const call=reader.parseTransaction({data});
    const {name,args:[account]}=call;
    calls.push(name);
    if(name==='lookup'){
      assert.equal(to,registry);
      assert.equal(account,'second');
    }
    const result={
      lookup:[1n,who],authority:account===BigInt(id('first'))?[sender,1n]:[authority,9n],
      balanceOf:[to===registry?1n:units(8000)],allowance:[allowance],
      credit:[credit],stake:[units(11)],directEarned:[0n],stakingEarned:[0n]
    }[name];
    return reader.encodeFunctionResult(name,result);
  }};
}
const prep=(provider,op,input)=>prepareAction(config,provider,sender,op,'first',input);

test('English and draft Japanese labels cover the same fields without fees embedded in phrases',()=>{
  const {en,ja}=copy;
  assert.deepEqual(Object.keys(en).sort(),Object.keys(ja).sort());
  for(const label of [en,ja])for(const text of Object.values(label)){
    assert.equal(typeof text,'string');
    assert(text.trim()&&!/[<>]|[0-9],[0-9]|[0-9]{2}/.test(text));
  }
  assert.equal(localeFor('ja-JP'),'ja');
  for(const tag of ['jafoo','en-GB','fr','__proto__',null])assert.equal(localeFor(tag),'en');
  assert.equal(ja.like,'いいね');
  assert.equal(ja.follow,'フォロー');
  assert.match(ja.carry,/出品中も残高は固定されません。譲渡までに出金/);
  assert.match(en.carry,/seller can still withdraw/);
  assert.match(ja.noFunds,/ウォレット画面で、このユーザー名に入金/);
  assert.match(ja.ready,/署名できます/);
  assert.match(ja.credited,/ユーザー名の残高/);
  assert.notEqual(ja.credited,ja.payee);
  assert.match(ja.epoch,/初代は1/);
  assert.doesNotMatch(ja.epoch,/譲渡回数/);
  assert.match(en.carry,/even outside/);
});

test('normalize a visible input only, never a non-ASCII lookalike or a different route',()=>{
  for(const text of [' @NeWHunter1 ','NEWHUNTER1','@newhunter1'])assert.equal(typedName(text),'newhunter1');
  for(const text of ['@@alice','@ ALICE','not one','King','ＦＯＯ','/a','A@','<img>','あ','@']){
    const value=typedName(text);
    assert(!/^[a-z0-9]+$/.test(value));
    assert.equal(typedName(value),value);
  }
});

test('one schedule supplies every displayed fee, direct credit and pool share',()=>{
  for(const [kind,fee,direct,pool] of [['like',2000,1600,400],['follow',30000,24000,6000],['recaw',4000,2000,2000],['post',5000,0,5000]]){
    const q=actionInfo(kind);
    assert.deepEqual([q.fee,q.direct,q.pool],[fee,direct,pool]);
    for(const label of Object.values(copy)){
      const s=splitText(label,kind,q);
      for(const n of [direct,pool].filter(Boolean))assert(s.includes(n.toLocaleString('en-US')+' CAW'));
      assert.throws(()=>splitText(label,kind,{...q,pool:pool+1}));
    }
  }
  assert.equal(amountText(123456789123456789123456789n),'123,456,789.123456789123456789');
  assert.equal(amountText(1n),'0.000000000000000001');
  for(const bad of ['-1','1e20','01','2.1'])assert.throws(()=>amountText(bad));
});

test('an unused, inconsistent or self-owned target is refused before simulating the transaction',async()=>{
  for(const args of [{who:ZeroAddress},{authority:address(7)},{who:sender}]){
    const provider=fixture(args);
    const err=await prep(provider,'follow','second').then(()=>assert.fail(),e=>e);
    if(args.who===ZeroAddress){
      assert.equal(provider.calls.filter(k=>k==='authority').length,1);
      for(const label of Object.values(copy))assert.equal(explainError(err,label),label.unknown);
    }else assert.match(err.message,/Recipient changed|another wallet/);
    assert(!provider.calls.includes('simulate'));
  }
});

test('refuse overspending by one unit and keep exact values in both languages',async()=>{
  for(const kind of ['withdraw','stake','post','follow']){
    const paid=actionInfo(kind).fee;
    const amount=units(paid||1);
    const provider=fixture({credit:amount-1n});
    await assert.rejects(prep(provider,kind,paid?'second':'1'),err=>{
      assert.equal(err.code,'LOW_CREDIT');
      for(const label of Object.values(copy)){
        const text=explainError(err,label);
        assert(text.includes(amountText(amount-1n)+' CAW')&&text.includes(amountText(amount)+' CAW'));
      }
      return true;
    });
    assert(!provider.calls.includes('simulate'));
  }
});

test('review data bind the correct name, epoch, amount and separate network cost, without changing calldata',async()=>{
  const r=await prep(fixture(),'follow','second');
  const original=JSON.stringify(r);
  assert.equal(r.payment.reference,toBeHex(BigInt(id('second')),32));
  assert.equal(r.payment.targetEpoch,'9');
  for(const label of Object.values(copy)){
    const value=reviewLines(label,r,actionInfo('follow'),token);
    for(const expected of ['@second','@first',label.follow,label.gas,'24,000 CAW','6,000 CAW',payee,ledger,sender,'30,000'])assert(value.includes(expected));
    assert(value.includes(label.credited+' @second'));
    assert(value.includes(label.epoch+' 1 ·')&&value.includes(label.epoch+' 9 ·'));
    for(const change of [{amount:'0'},{approval:true},{payee:''},{funded:false}]){
      assert.throws(()=>reviewLines(label,{...r,payment:{...r.payment,...change}},actionInfo('follow'),token));
    }
  }
  assert.equal(JSON.stringify(r),original);
});

test('approval and deposit each warn about transfer and show the exact value',async()=>{
  for(const allowance of [0n,1n]){
    const r=await prep(fixture({allowance}),'deposit','0.000000000000000001');
    assert.equal(r.tx.to,allowance?ledger:token);
    for(const label of Object.values(copy)){
      const text=reviewLines(label,r,actionInfo('deposit'),token);
      assert(text.includes(label.carry)&&text.includes('0.000000000000000001'));
      assert.equal(text.includes(label.separate),!allowance);
    }
  }
});
