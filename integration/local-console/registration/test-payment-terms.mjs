// Read-only. No RPC transport, no wallet and no signed messages.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Interface,ZeroAddress,id,parseEther,toBeHex} from 'ethers';
import {paymentInfo as actionInfo,prepareAction} from './funded-actions.mjs';
import {copy,typedName,amountText,localeFor,splitText,reviewLines,explainError,authorLines,reactionReview} from './payment-terms.mjs';

test('a reverted transaction can cost gas and is distinct from cancellation in Japanese',()=>{
  assert.match(copy.ja.reverted,/失敗しました（リバート）。ガス代/);
  assert.doesNotMatch(copy.ja.reverted,/取り消|キャンセル/);
  assert.match(copy.ja.returned,/投稿時のウォレットに戻って.*代数/);
  assert.match(copy.ja.back,/ほかの所有者を経て.*戻って.*所有者の代数は変わって.*出金/);
  assert.match(copy.en.back,/returned.*later ownership period.*withdraw/);
});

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

function fixture({who=payee,authority=who,credit=units(42000),allowance=0n,fail=null}={}){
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
      if(fail)throw fail;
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
test('show original and recipient periods for the same writer, a new owner and a return',()=>{
  for(const kind of ['like','recaw'])for(const label of Object.values(copy)){
    const p={kind,funded:true,name:'first',epoch:'1',recipient:payee,payee:'second',targetEpoch:'9',
      amount:String(units(actionInfo(kind).fee)),credit:String(units(40000)),sender,target:ledger,approval:false};
    const o={name:'second',writer:address(6),epoch:'2'};
    function lines(original,payment=p){
      return reviewLines(label,{original,payment,needsApproval:false},actionInfo(kind),token);
    }
    const info=lines(o);
    assert(info.includes(label.changed)&&info.includes(label.writer+' '+o.writer)&&
      info.includes(label.epoch+' 2')&&info.includes(label.epoch+' 9')&&info.includes(label.pending));
    assert(info.indexOf(o.writer)<info.indexOf(label.changed));
    assert(lines({...o,writer:payee}).includes(label.returned));
    const before=lines({...o,writer:payee,epoch:'9'});
    assert(!before.includes(label.changed)&&!before.includes(label.returned));
    const mixed='0x'+'aB'.repeat(20);
    assert.equal(authorLines(label,{original:{...o,writer:mixed,epoch:'9'},payment:{...p,recipient:mixed.toLowerCase()}}).length,1);
    for(const bad of [null,{...o,writer:ZeroAddress},{...o,name:'other'},{...o,epoch:'09'},{...o,epoch:'9'},{...o,epoch:'10'}])
      assert.throws(()=>lines(bad),e=>e.message===label.changedReview);
    assert.deepEqual(authorLines(label,{payment:{kind:'follow'}}),[]);
  }
});

test('an empty pool stops the entire fee before submission, never reinterpret unrelated errors',async()=>{
  const data=reader.encodeErrorResult('Error',['NO_ELIGIBLE_STAKE']);
  for(const fail of [{data},{info:{error:{data}}},{error:{data}}]){
    for(const [kind,value] of [['post','in the journal'],['follow','second']]){
      await assert.rejects(prep(fixture({fail}),kind,value),err=>{
        assert.equal(err.code,'NO_ELIGIBLE_STAKE');
        for(const label of Object.values(copy))assert.equal(explainError(err,label),label.noPool);
        return true;
      });
    }
    await assert.rejects(prep(fixture({fail}),'withdraw','1'),e=>e===fail);
  }
  for(const fail of [Error('NO_ELIGIBLE_STAKE'),{data:data+'00'},{data:'0x'},{code:'TIMEOUT'}])
    await assert.rejects(prep(fixture({fail}),'post','test'),e=>e===fail);
});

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

test('compact consent identifies the withdrawer for every review and preserves the evidence',()=>{
  for(const kind of ['like','recaw'])for(const label of Object.values(copy)){
    const quote=actionInfo(kind);
    const p={kind,funded:true,name:'first',epoch:'1',recipient:payee,payee:'second',targetEpoch:'9',
      amount:String(units(quote.fee)),credit:String(units(40000)),reference:id('post'),sender,target:ledger,approval:false};
    for(const [state,writer,epoch] of [['kept',payee,'9'],['moved',address(6),'2'],['back',payee,'2']]){
      const r={original:{name:'second',writer,epoch},payment:p,needsApproval:false};
      const view=reactionReview(label,r,quote,token);
      assert.equal(view.details,reviewLines(label,r,quote,token)+'\n'+label.postId+' '+p.reference);
      assert(view.details.includes(writer)&&view.details.includes(payee));
      assert.equal(view.state,state);
      assert.equal(view.who,label[state]);
      assert.equal(/later ownership period|所有者の代数は変わって/.test(view.who),state==='back');
      assert.match(view.who,/withdraw|出金/);
      assert(view.from.includes('@first')&&view.from.includes('40,000'));
      assert(view.title.includes(quote.fee.toLocaleString('en-US')));
      assert(view.split.includes('@second +'+quote.direct.toLocaleString('en-US')+' CAW'));
      assert(view.split.includes(label.pool+' +'+quote.pool.toLocaleString('en-US')+' CAW'));
      assert(![view.from,view.title,view.split,view.who].join(' ').includes('0x'));
      // A short display never licenses skipping validation of either record.
      for(const change of [{recipient:ZeroAddress},{amount:'0'},{targetEpoch:'0'},{targetEpoch:'01'},
                            {name:'<bad>'},{approval:true},{credit:'1'},{sender:payee},{sender:ZeroAddress},
                            {target:ZeroAddress},{epoch:'01'},{reference:'0x00'},{reference:'0x'+'0'.repeat(64)},
                            {name:p.payee},{name:undefined},{credit:'01'}])
        assert.throws(()=>reactionReview(label,{...r,payment:{...p,...change}},quote,token));
      assert.throws(()=>reactionReview(label,r,{...quote,direct:quote.direct+1},token));
      assert.throws(()=>reactionReview(label,{...r,original:null},quote,token));
    }
  }
  assert.equal(reactionReview(copy.en,{payment:{kind:'follow'}}),null);
});

test('one change cannot return the name to its starting wallet',()=>{
  const same='0x'+'aB'.repeat(20),prior=2n**230n;
  for(const kind of ['like','recaw'])for(const label of Object.values(copy)){
    const quote=actionInfo(kind);
    const check=(writer,delta)=>{
      const payment={kind,funded:true,name:'first',epoch:'1',recipient:same.toLowerCase(),payee:'second',
        targetEpoch:String(prior+BigInt(delta)),amount:String(units(quote.fee)),credit:String(units(40000)),
        reference:id('post'),sender,target:ledger,approval:false};
      const original={name:'second',writer,epoch:String(prior)};
      return reactionReview(label,{original,payment,needsApproval:false},quote,token);
    };
    assert.equal(check(same,0).state,'kept');
    assert.throws(()=>check(address(7),0));
    assert.throws(()=>check(same,1));
    assert.equal(check(address(7),1).state,'moved');
    assert.equal(check(same,2).state,'back');
    assert.equal(check(address(7),2).state,'moved');
    assert.throws(()=>check(same,-1));
  }
});
