// No locator, owner address, receipt, key, original authorization or sponsor
// record as input. This reader searches one pinned, isolated local history.
import {eth,need,chain} from '../pilot/roots.mjs';
import {readAccount} from '../browser/pilot/account.mjs';
import {rediscover} from '../browser/pilot/return.mjs';
import {walk,deployment,tip} from './walk.mjs';
const {AbiCoder,Interface,Transaction,ZeroAddress,id,getAddress,keccak256,toQuantity}=eth;
const coder=AbiCoder.defaultAbiCoder();

function windowAt(rpc,b){
  return (method,params)=>method==='eth_getBlockByNumber'&&params[0]==='latest'&&params[1]===false ?
    Promise.resolve(b) : rpc(method,params);
}

// Each single-block search uses the original verifier, including signature,
// nonce, receipt, sender and state change checks. No larger implicit search
// limit. Every candidate header must first be on the path to the external pin.
export async function readByName({rpc,anchor,name,artifacts}){
  need(typeof name==='string'&&/^[a-z0-9]{1,64}$/.test(name),'Enter the exact registered username');
  const {headers,blocks,pages}=await walk(rpc,anchor);
  const {record,origin}=await deployment(rpc,blocks,artifacts);
  const {CawUsernameRegistration:registry,FundedNames:pool,FundedWallet:wallet}=record.contracts;
  const reg=new Interface(artifacts.CawUsernameRegistration.abi);
  const ledger=new Interface(artifacts.FundedNames.abi);
  const account=BigInt(id(name));
  const address=origin; // A distinct public comparison account for the token reader.
  const states=new Map();
  async function at(n){
    if(!states.has(n))states.set(n,await readAccount({rpc,record,address,name,tip:tip(headers[n])}));
    return states.get(n);
  }
  const current=await at(anchor.number);
  need(current.funds.owned,'Name is not currently held by this deployment wallet');
  let owner=ZeroAddress,epoch=0n,postCount=0;
  const owners=[],posts=[],actions=[],failed=[];
  for(const b of blocks.slice(5)){
    const n=b.number,entry=b.entries[0];
    if(!entry)continue;
    if(entry.status==='0x0'){
      failed.push(n);
      continue;
    }
    for(const l of entry.logs){
      const emitter=getAddress(l.address);
      if(emitter===registry.address){
        const event=reg.parseLog(l);
        if(event?.name!=='Transfer'||event.args[2]!==account)continue;
        const [from,to]=event.args;
        need(from===owner&&to!==ZeroAddress,'Unresolved owner chain');
        owner=to;
        epoch++;
        if(from!==ZeroAddress){
          const prev=await at(n-1);
          need(prev.funds.owner===from&&prev.funds.epoch===epoch-1n,'Unverified previous owner');
        }
        const row=await at(n);
        need(row.funds.owner===owner&&row.funds.epoch===epoch,'Unverified receiver');
        owners.push({block:n,from,owner,epoch,credit:row.funds.credit,stake:row.funds.stake});
      }else if(emitter===pool.address){
        const event=ledger.parseLog(l);
        if(event?.name!=='Publish')continue;
        const [post,author,writer,when,body]=event.args;
        postCount++;
        const computed=keccak256(coder.encode(
          ['uint256','address','uint256','uint256','uint256','bytes32'],
          [chain,pool.address,postCount,author,when,id(body)]));
        need(post===computed,'Post commitment mismatch');
        if(author!==account)continue;
        need(writer===owner&&when===epoch,'Invalid historical attribution');
        posts.push({block:n,post,writer,epoch,body});
      }
    }
    const tx=Transaction.from(entry.txBytes);
    if(tx.to!==wallet.address)continue;
    const intent=await rediscover({rpc:windowAt(rpc,headers[n]),name,record:{...record,checkpoint:{number:n-1}}});
    const report=intent.reports[0];
    for(const [height,funds] of [[n-1,report.before],[n,report.after]]){
      const row=await at(height);
      for(const field of ['owner','epoch','credit','stake','direct','rewards'])
        need(row.funds[field]===funds[field],'Independent state change mismatch');
    }
    need(intent.block===n&&intent.tx===entry.hash&&intent.hash===b.hash&&report.name===name,
      'Different name or transaction');
    actions.push({block:n,tx:intent.tx,digest:intent.digest,operation:report.operation,
      payer:entry.signer,before:report.before,after:report.after});
  }
  need(owner===current.funds.owner&&epoch===current.funds.epoch&&
    current.nonce===BigInt(actions.length)&&actions.length>0,'Unresolved wallet history');
  need((await rpc('eth_getBlockByNumber',[toQuantity(anchor.number),false]))?.hash===anchor.hash&&
    await rpc('eth_chainId',[])===toQuantity(chain),'Pin changed while reading');
  return {scope:'LOCAL_CANCUN_ONLY',name,anchor,pages,contracts:record.contracts,
    current:{...current.funds,walletNonce:current.nonce,walletTokens:current.custody},
    snapshots:[...states.keys()].sort((a,b)=>a-b).map(block=>{
      const row=states.get(block),{owner,epoch,credit,stake,direct,rewards,pending}=row.funds;
      return {block,owner,epoch,credit,stake,direct,rewards,pending,walletNonce:row.nonce,walletTokens:row.custody};
    }),owners,posts,actions,failed,completeOnlyForPinnedFixture:true,
    publicFinality:false,independentOperators:false,authorityRecovered:false,broadcast:false};
}

// A bounded miss is inconclusive. Keep the previous search and its result
// visible, separately from the complete walk of this tiny local history.
export async function recentWindow({rpc,anchor,artifacts,name}){
  const {headers,blocks}=await walk(rpc,anchor);
  const {record}=await deployment(rpc,blocks,artifacts);
  try{
    return await rediscover({rpc:windowAt(rpc,headers.at(-1)),record,name});
  }catch(err){
    if(err.message!=='No verified name match in the local window')throw err;
    return {status:'INCOMPLETE',reason:'No verified name match in the local window',resend:false};
  }
}
