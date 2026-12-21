// E-01 only. A separate arithmetic and transaction reader. No Geth output
// supplies opening native balances, transaction counts, receipts or prices.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openSync,closeSync,fstatSync,readSync} from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const {Transaction,getAddress,keccak256,version}=createRequire(import.meta.url)('ethers');
const fixed='216c5ffde44fc6bd07d6c7a61b949ba0999322d51b6a7a205257264f8fd5c939';
const hash=b=>createHash('sha256').update(b).digest('hex');
const roles=['relay','alternate'];

function local(name,bound){
  const fd=openSync(name,'r');
  try{
    const st=fstatSync(fd);
    assert(st.isFile()&&st.size>0&&st.size<=bound,'local size');
    const data=Buffer.alloc(st.size);
    let pos=0;
    while(pos<st.size){
      const got=readSync(fd,data,pos,st.size-pos,null);
      assert(got,'truncated');
      pos+=got;
    }
    assert.equal(readSync(fd,Buffer.alloc(1),0,1,null),0);
    return data;
  }finally{closeSync(fd);}
}

// The interpreter receives only already pinned bytes, never a command,
// archive path or member name from the caller. No extraction to disk.
function reference(bytes){
  assert.equal(hash(bytes),fixed,'wrong public trial');
  const unpack=`
import io,zipfile,json,sys
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
def read(name):
    return json.loads(z.read("CAWmmunity_Issue7_E01_Evidence/"+name+".json"))
before=[]
for e in read("EXECUTION_LOGS/parent-rpc"):
    q=e["request"]
    if q["method"]=="evm_snapshot":
        break
    if q["method"] in ("anvil_setBalance","eth_sendRawTransaction"):
        before.append(q)
attempts=read("OBSERVATIONS")[4:6]
print(json.dumps([before,read("EXECUTION_LOGS/setup-transactions")[:11],
    [[e["worker"]["raw"],e["submitter"],e["receipt"]] for e in attempts]]))
`;
  const [prefix,rows,entries]=JSON.parse(execFileSync('python3',['-I','-c',unpack],
    {input:bytes,timeout:12000,maxBuffer:4<<20}));
  const accounts=new Map();
  let seq=0;
  function decode(raw,address,r){
    const tx=Transaction.from(raw);
    assert(tx.isSigned()&&tx.serialized===raw&&tx.chainId===31337n&&tx.type===2&&tx.value===0n);
    assert.equal(tx.from,getAddress(address));
    assert.equal(tx.hash,r.transactionHash);
    assert.equal(tx.hash,keccak256(raw));
    assert.equal(tx.from,getAddress(r.from));
    return tx;
  }
  for(const {method,params:[v,b]} of prefix){
    if(method==='anvil_setBalance'){
      const who=getAddress(v);
      assert(seq===0&&!accounts.has(who));
      accounts.set(who,{Address:who,Nonce:'0',Wei:String(BigInt(b))});
      continue;
    }
    const {raw,receipt,signer,nativeSpent,nativeBefore,nativeAfter}=rows[seq++];
    assert.equal(v,raw);
    const tx=decode(raw,signer,receipt);
    const state=accounts.get(tx.from);
    const spent=BigInt(receipt.gasUsed)*BigInt(receipt.effectiveGasPrice);
    assert.equal(BigInt(receipt.blockNumber),BigInt(seq));
    assert.equal(String(tx.nonce),state.Nonce);
    assert.equal(state.Wei,String(nativeBefore));
    assert.equal(spent,BigInt(nativeSpent));
    state.Nonce=String(tx.nonce+1);
    state.Wei=String(BigInt(state.Wei)-spent);
    assert.equal(state.Wei,String(nativeAfter));
  }
  assert.equal(seq,11);
  const routes=entries.map(([raw,from,receipt],i)=>{
    const tx=decode(raw,from,receipt);
    const start=accounts.get(tx.from);
    assert.equal(start.Nonce,String(tx.nonce));
    assert.equal(BigInt(receipt.status),BigInt(1-i));
    return {tx,start,gas:BigInt(receipt.gasUsed),price:BigInt(receipt.effectiveGasPrice)};
  });
  const [a,b]=routes;
  assert(a.tx.from!==b.tx.from && a.tx.data===b.tx.data && a.tx.to===b.tx.to);
  assert(a.price===b.price&&a.tx.gasLimit===b.tx.gasLimit&&a.tx.maxFeePerGas===b.tx.maxFeePerGas&&
    a.tx.maxPriorityFeePerGas===b.tx.maxPriorityFeePerGas);
  return routes;
}

function compare(routes,report){
  assert.equal(report.Scope,'LOCAL_FIXED_E01_COUNTERFACTUAL');
  assert.equal(report.Paths.length,2);
  for(const flag of ['PublicInclusionProved','OperatorIndependence','RealPayment','WalletUsed'])
    assert.equal(report[flag],false);
  return report.Paths.map(({Disclosure:d,Approval,Outcomes},first)=>{
    assert.equal(Approval,hash(JSON.stringify(d)));
    assert.equal(d.Fixture,fixed);
    assert.equal(d.Route,roles[first]);
    assert.equal(d.Target,routes[first].tx.to);
    assert(d.NoLiveExecution===true&&d.Chain===31337&&d.Decimals===18&&d.Scope===report.Scope);
    assert.equal(Outcomes.length,2);
    assert.deepEqual(d.Estimate,Outcomes[0]);
    const state=routes.map(r=>({...r.start}));
    return Outcomes.map((o,pos)=>{
      const index=pos===0?first:1-first;
      const {tx,price}=routes[index];
      // Only this fixed exercise has identical payloads, caps and prices.
      // Use the observed *position's* gas, independent of sender order.
      const gas=routes[pos].gas,fee=price*gas;
      assert.equal(o.Position,pos);
      assert.equal(o.Label,roles[index]);
      assert.equal(o.Outcome,pos===0?'SETTLED':'REVERTED');
      assert.equal(o.AttemptHash,tx.hash);
      assert.equal(o.CalldataHash,keccak256(tx.data));
      assert.equal(o.NativePayer,tx.from);
      assert.equal(o.GasUsed,Number(gas));
      assert.equal(o.NativeWei,String(fee));
      assert.equal(o.MaxNativeWei,String(tx.gasLimit*tx.maxFeePerGas));
      const before=structuredClone(state);
      assert.equal(state[index].Nonce,String(tx.nonce));
      state[index].Nonce=String(tx.nonce+1);
      state[index].Wei=String(BigInt(state[index].Wei)-fee);
      assert.deepEqual(o.Native,{EnvelopeNonce:String(tx.nonce),PriceWei:String(price),Before:before,After:state});
      assert.deepEqual(o.Before.Nonces,[String(pos),'0','0']);
      assert.deepEqual(o.After.Nonces,['1','0','0']);
      assert.equal(o.TestCharge,pos===0?'5000000000000000000000':'0');
      if(pos===1){
        assert.deepEqual(o.Before,Outcomes[0].After);
        assert.deepEqual(o.After,o.Before);
      }
      return {payer:roles[index],counts:state.map(t=>t.Nonce),wei:state.map(t=>t.Wei),
        applicationNonce:o.After.Nonces[0],gasWei:String(fee)};
    });
  });
}

export function check(bytes,report,controls=false){
  assert.equal(version,'6.16.0','use the pinned reader');
  const routes=reference(bytes);
  const orders=compare(routes,report);
  let refused=0;
  if(controls) for(let i=0;i<2;i++)for(let p=0;p<2;p++){
    for(const edit of [
      o=>o.Native.EnvelopeNonce='9',
      o=>o.Native.PriceWei='0',
      o=>o.Native.Before[0].Nonce='9',
      o=>o.Native.After[0].Nonce='9',
      o=>o.Native.After[1].Nonce='9',
      o=>o.Native.After[1].Wei='1',
      o=>o.Native.After[0].Wei='0',
      o=>o.Native.Before.reverse(),
      o=>o.NativePayer=routes[1-(i^p)].tx.from,
      o=>o.After.Nonces[0]='2',
      o=>delete o.Native]){
      const altered=structuredClone(report);
      const path=altered.Paths[i];
      edit(path.Outcomes[p]);
      if(p===0){
        // Even a self-consistent altered quote must disagree with the inputs.
        path.Disclosure.Estimate=structuredClone(path.Outcomes[0]);
        path.Approval=hash(JSON.stringify(path.Disclosure));
      }
      assert.throws(()=>compare(routes,altered));
      refused++;
    }
  }
  return {scope:'E01_FIXED_PAYER_CHECK',opening:routes.map(r=>r.start),orders,refused,
    executionReperformed:false,authenticatedInclusion:false,operatorIndependence:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [zip,result,mode,...other]=process.argv.slice(2);
    assert(zip&&result&&(mode===undefined||mode==='--controls')&&!other.length);
    const bytes=local(result,128<<10);
    const report=JSON.parse(bytes);
    // Reject duplicate keys and ambiguous alternate encodings.
    assert.equal(bytes.toString(),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(check(local(zip,32<<20),report,mode==='--controls'),null,2));
  }catch(err){
    const message=err.code==='ERR_ASSERTION'?'input, checkout or arithmetic disagreed':'reader error';
    console.error('INCOMPLETE. '+message+'. Check pinned files and dependencies.');
    process.exitCode=2;
  }
}
