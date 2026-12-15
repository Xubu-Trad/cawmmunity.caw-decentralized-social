// A bounded, local, independent reader of the acceptance exercise. Start with
// a pinned final header and public chain data. No names, post IDs, wallet
// database, sponsor journal, signed intent hints or expected balances as input.
// Reconstruct only the isolated fixed-price, direct-call, even-division profile.
// Reject unsupported activity rather than silently rounding or dropping a row.
import assert from 'node:assert/strict';
import {eth,chain,need,root,sha} from './roots.mjs';
import {authenticate} from '../replay/execute.mjs';
import {encodeHeader,readBlockEntry} from '../../../integration/local-console/registration/single-post-proof.mjs';
import {verifyFundedArtifacts} from '../funded-build.mjs';
import {word,proveSlots} from '../observer/state.mjs';
import {inspectFundsAt} from '../../../integration/local-console/registration/verified-funds.mjs';

const {Transaction,Interface,ZeroHash,ZeroAddress,concat,keccak256,id,getAddress,getCreateAddress,toQuantity,AbiCoder}=eth;
const roles=['TestCaw','CawUsernameRegistration','FundedNames'];
const sink='0xdEAD000000000000000042069420694206942069';
const units=n=>BigInt(n)*10n**18n;
const grant=units(2000000000000),price=units(1000000);
const genesis='0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92';
const H=(k,n)=>keccak256(concat([word(k),word(n)]));
const total=xs=>xs.reduce((a,b)=>a+b,0n);
const hex=/^0x[0-9a-f]{64}$/;
export const json=obj=>JSON.stringify(obj,(_,x)=>typeof x==='bigint'?String(x):x);

export async function readLocalBlock(rpc,n,parent){
  const height=toQuantity(n);
  const b=await rpc('eth_getBlockByNumber',[height,false]);
  need(b?.number===height&&b.parentHash===parent&&b.timestamp===toQuantity(1900000000+n),'block continuity');
  const header=encodeHeader(b);
  need(b.transactions.length>0&&b.transactions.length<=32,'unrecognized block size');
  let gas=0n,nextLog=0;
  const entries=[];
  for(const [i,hash] of b.transactions.entries()){
    let rc;
    const {txBytes,receipt}=await readBlockEntry(async(m,args)=>{
      const reply=await rpc(m,args);
      if(m==='eth_getTransactionReceipt')rc=reply;
      return reply;
    },b,i);
    const signer=authenticate(txBytes,hash,rc);
    const tx=Transaction.from(txBytes);
    need(tx.value===0n&&BigInt(rc.cumulativeGasUsed)===gas+BigInt(rc.gasUsed),'value or gas');
    gas=BigInt(rc.cumulativeGasUsed);
    need(rc.status==='0x1'||!rc.logs.length,'failed logs');
    for(const l of rc.logs){
      need(l.blockHash===b.hash&&l.blockNumber===height&&l.logIndex===toQuantity(nextLog++)&&
        l.transactionIndex===toQuantity(i)&&l.transactionHash===hash&&l.removed===false,'wrong log location');
    }
    entries.push({hash,txBytes,receipt,signer,status:rc.status,logs:rc.logs});
  }
  need(gas===BigInt(b.gasUsed)&&root(entries.map(x=>x.txBytes))===b.transactionsRoot&&
    root(entries.map(x=>x.receipt))===b.receiptsRoot,'ordered commitments');
  return {number:n,hash:b.hash,header,stateRoot:b.stateRoot,transactionsRoot:b.transactionsRoot,
    receiptsRoot:b.receiptsRoot,entries};
}

export async function recoverLocal(rpc,artifacts,anchor){
  verifyFundedArtifacts(artifacts);
  need(await rpc('eth_chainId',[])===toQuantity(chain)&&hex.test(anchor.hash)&&
    Number.isSafeInteger(anchor.height)&&anchor.height>=3&&anchor.height<=80,'expected local pin');
  const blocks=[];
  let parent=genesis;
  // Authenticate the complete interval before displaying any content.
  for(let n=1;n<=anchor.height;n++){
    const b=await readLocalBlock(rpc,n,parent);
    blocks.push(b);
    parent=b.hash;
  }
  need(parent===anchor.hash,'end of interval');
  const names=new Map(),posts=new Map(),links=new Map(),balances=new Map(),calls=new Map(),claims=new Set();
  const record={chainId:chain,contracts:{}},accepted=[],rejected=[],moves=[];
  const get=a=>balances.get(a)??0n;
  const byAccount=id=>{const row=names.get(id);need(!!row,'unregistered');return row;};
  const view=()=>({accounts:[...names.values()].map(x=>({...x})),backing:get(pool)});
  let token,registry,pool,origin,logCount=0;
  const iToken=new Interface(artifacts.TestCaw.abi);
  const iReg=new Interface(artifacts.CawUsernameRegistration.abi);
  const iLedger=new Interface(artifacts.FundedNames.abi);
  for(const b of blocks){
    for(const ent of b.entries){
      const tx=Transaction.from(ent.txBytes);
      const from=ent.signer,to=tx.to;
      need(tx.nonce===(calls.get(from)??0),'missing account activity');
      calls.set(from,tx.nonce+1);
      if(!to){
        const n=Object.keys(record.contracts).length;
        need(n<3&&b.number===n+1&&ent.status==='0x1','unexpected creation');
        if(!n)origin=from;
        const name=roles[n];
        const code='0x'+artifacts[name].evm.bytecode.object;
        const dep=n===0?[]:[word(n===1?token:registry)];
        need(tx.data===concat([code,...dep])&&from===origin&&tx.nonce===n,'creation binding');
        const address=getCreateAddress(tx);
        if(!n)token=address;else if(n===1)registry=address;else pool=address;
        const runtime=await rpc('eth_getCode',[address,{blockHash:anchor.hash,requireCanonical:true}]);
        record.contracts[name]={address,runtimeKeccak256:keccak256(runtime)};
      }
      need(origin&&(!to||[token,registry,pool].includes(to)),'unrecognized actor');
      const abi=to===token?iToken:to===registry?iReg:iLedger;
      const action=to?abi.parseTransaction({data:tx.data}):null;
      if(to)need(action&&abi.encodeFunctionData(action.fragment,action.args)===tx.data,'non-canonical call');
      const a=action?.args;
      if(ent.status==='0x0'){
        need(to===pool&&action.name==='execute','unknown rejection');
        const row=byAccount(a[0].account);
        need(from!==row.owner&&row.epoch===a[0].epoch,'expected prior owner');
        rejected.push({op:Number(a[0].op),account:row.name,at:b.number});
        continue;
      }
      const events=ent.logs.map(log=>{
        logCount++;
        const address=getAddress(log.address);
        need([token,registry,pool].includes(address),'unknown emitter');
        const contract=address===token?iToken:address===registry?iReg:iLedger;
        const ev=contract.parseLog(log);
        need(ev,'unknown log');
        const encoded=contract.encodeEventLog(ev.fragment,ev.args);
        assert.deepEqual({topics:log.topics,data:log.data},encoded);
        return {address,event:ev.name,args:ev.args.toArray()};
      });
      function expectEvent(address,event,args){
        assert.deepEqual(events.shift(),{address,event,args});
      }
      function transfer(src,dst,n){
        expectEvent(token,'Transfer',[src,dst,n]);
        if(src!==ZeroAddress){
          need(get(src)>=n,'token deficit');
          balances.set(src,get(src)-n);
        }
        balances.set(dst,get(dst)+n);
      }
      if(!to){
        if(b.number===1)transfer(ZeroAddress,token,grant*10000n);
      }else if(to===token){
        if(action.name==='claim'){
          need(!claims.has(from),'duplicate grant');
          transfer(token,from,grant);
          claims.add(from);
        }else{
          need(action.name==='approve'&&[registry,pool].includes(a[0]),'unexpected allowance');
          expectEvent(token,'Approval',[from,a[0],a[1]]);
        }
      }else if(to===registry){
        if(action.name==='register'){
          const name=a[0],account=BigInt(id(name));
          need(/^[a-z0-9]{8,64}$/.test(name)&&!names.has(account),'unexpected username');
          transfer(from,sink,price);
          expectEvent(registry,'Transfer',[ZeroAddress,from,account]);
          names.set(account,{name,owner:from,epoch:1n,credit:0n,stake:0n,direct:0n,rewards:0n});
        }else{
          need(action.signature==='safeTransferFrom(address,address,uint256)','wrong transfer type');
          const [old,next,account]=a,row=byAccount(account);
          need(from===old&&old===row.owner&&next!==old&&next!==ZeroAddress,'owner mismatch');
          expectEvent(registry,'Transfer',[old,next,account]);
          moves.push({prior:{...row},next,at:b.number});
          row.owner=next;row.epoch++;
        }
      }else{
        need(action.name==='execute','unexpected ledger call');
        const {op,account,epoch,amount,target,targetEpoch,body}=a[0];
        const row=byAccount(account);
        need(row.epoch===epoch&&row.owner===from&&amount>0n,'bad epoch or owner');
        if(op<=4n)need(target===ZeroHash&&!targetEpoch,'unexpected target');
        if(op!==4n)need(!body,'unexpected text');
        if(op===0n){transfer(from,pool,amount);row.credit+=amount;}
        else if(op===3n){row.stake-=amount;row.credit+=amount;}
        else{
          row.credit-=amount;
          if(op===1n)transfer(pool,from,amount);
          else if(op===2n)row.stake+=amount;
          else{
            need(op>=4n&&op<=7n&&amount===units([5000,2000,4000,30000][Number(op)-4]),'price');
            const direct=units([0,1600,2000,24000][Number(op)-4]);
            if(op===4n){
              const post=keccak256(AbiCoder.defaultAbiCoder().encode(
                ['uint256','address','uint256','uint256','uint256','bytes32'],
                [chain,pool,posts.size+1,account,epoch,id(body)]));
              need(!posts.has(post)&&body.length>0,'post id');
              expectEvent(pool,'Publish',[post,account,from,epoch,body]);
              posts.set(post,{post,account,writer:from,epoch,body});
            }else{
              const dest=op===7n?BigInt(target):posts.get(target)?.account;
              const payee=byAccount(dest);
              const key=json([account,op,target]);
              need(!links.has(key)&&payee.epoch===targetEpoch&&payee.owner!==from,'target');
              links.set(key,{op,account,target});
              payee.credit+=direct;payee.direct+=direct;
              expectEvent(pool,'Paid',[dest,direct,false]);
            }
            const eligible=[...names.values()].filter(n=>n.owner!==from&&n.stake);
            const weight=total(eligible.map(x=>x.stake)),fee=amount-direct;
            need(weight>0n,'no eligible stake');
            expectEvent(pool,'PoolReward',[fee,weight]);
            for(const part of eligible){
              need(fee*part.stake%weight===0n,'non-exact split outside this exercise');
              const earned=fee*part.stake/weight;
              part.credit+=earned;part.rewards+=earned;
            }
          }
        }
        need(row.credit>=0n&&row.stake>=0n,'negative balance');
        expectEvent(pool,'Applied',[account,epoch,op,amount,target,targetEpoch]);
      }
      need(!events.length,'extra log');
      need(total([...balances.values()])===grant*10000n&&
        total([...names.values()].map(x=>x.credit+x.stake))===get(pool),'solvency');
      accepted.push({height:b.number,...view()});
    }
  }
  need(names.size===3&&moves.length===1&&posts.size===4&&links.size===3&&claims.size===3,'incomplete rehearsal');
  const tip={executionBlock:anchor.height,executionHash:anchor.hash,stateRoot:blocks.at(-1).stateRoot,localAnvil:true};
  for(const row of names.values()){
    const actual=await inspectFundsAt(tip,record,row.name,rpc);
    const {name,...expected}=row;
    assert.deepEqual(actual,expected);
  }
  const tokenKeys=[...balances.keys()].map(a=>H(a,0));
  const prove=(r,slots)=>proveSlots(tip,rpc,r.address.toLowerCase(),r.runtimeKeccak256,slots);
  const tokens=await prove(record.contracts.TestCaw,[word(2),...tokenKeys]);
  need(tokens(word(2))===grant*10000n,'supply proof');
  for(const [address,n] of balances)need(tokens(H(address,0))===n,'token proof');

  const values=new Map([[word(11),BigInt(posts.size)],[word(6),total([...names.values()].map(r=>r.stake))]]);
  values.set(word(5),get(pool)-values.get(word(6)));
  for(const {post,account,writer,epoch} of posts.values()){
    const k=BigInt(H(post,12));
    for(const [i,value] of [account,BigInt(writer),epoch].entries())values.set(word(k+BigInt(i)),value);
  }
  for(const {account,op,target} of links.values())values.set(H(target,H(account,op+8n)),1n);
  const funds=await prove(record.contracts.FundedNames,[...values.keys()]);
  for(const [k,value] of values)need(funds(k)===value,'post, link or vault proof');
  const summary={accepted,moves,rejected,posts:[...posts.values()],links:[...links.values()],wallets:[...balances.entries()]};
  return {summary,sha256:sha(json(summary)),logCount,transactions:accepted.length+rejected.length,
    allTries:true,stateRoot:tip.stateRoot,extraProvedWords:values.size+tokenKeys.length+1};
}
