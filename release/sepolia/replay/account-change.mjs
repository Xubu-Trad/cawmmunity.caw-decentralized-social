// Low-level consumer of the in-process replay result. An arbitrary JSON report
// is not evidence. The public entry point always reruns finality and Geth first.
import {createRequire} from 'node:module';
import {inspectFundsAt} from '../../../integration/local-console/registration/verified-funds.mjs';
import {proveSlots,word} from '../observer/state.mjs';
const {Interface,getAddress,id,parseEther,ZeroAddress,keccak256,concat}=createRequire(
  new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const events=new Interface([
  'event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)',
  'event Applied(uint256 indexed account,uint256 epoch,uint8 op,uint256 amount,bytes32 target,uint256 targetEpoch)',
  'event Paid(uint256 indexed recipient,uint256 amount,bool staking)',
  'event PoolReward(uint256 amount,uint256 eligibleWeight)'
]);
const operations=['deposit','withdraw','stake','unstake','publish','like','reCAW','follow'];
const fees=[['5000','0'],['2000','1600'],['4000','2000'],['30000','24000']];
const fields=['credit','stake','direct','rewards'];
function check(condition,label) {
  if(!condition) throw Error('Receipt to account mismatch: '+label);
}
const delta=(a,b)=>Object.fromEntries(fields.map(k=>[k,b[k]-a[k]]));
const hash=v=>typeof v==='string' && /^0x[0-9a-f]{64}$/.test(v);

// An interval can only be attributed to one receipt when no other transaction
// emitted from either pinned contract. This covers indirect payouts and the
// shared reward tree. Do not assume that an unrelated payer is harmless.
export async function accountChange({execution,txHash,record,name,rpc,localAnvil=false}) {
  const rc=execution.Selected;
  check(hash(txHash) && rc?.transactionHash===txHash && rc.status==='0x1' &&
    rc.blockHash===execution.Hash && BigInt(rc.blockNumber)===BigInt(execution.Block) &&
    BigInt(rc.transactionIndex)<BigInt(execution.Transactions),'successful selected receipt required');
  check([execution.Hash,execution.ParentHash,execution.ParentState,execution.StateRoot].every(hash) &&
    execution.Hash!==execution.ParentHash && Number.isSafeInteger(execution.Block) && execution.Block>0,'block');
  check(/^[a-z0-9]{1,64}$/.test(name) && typeof name==='string','name');
  const key=BigInt(id(name));
  const registry=getAddress(record.contracts.CawUsernameRegistration.address);
  const ledger=getAddress(record.contracts.FundedNames.address);
  const relevant=addr=>[registry,ledger].includes(getAddress(addr));
  check(!execution.OtherEmitters.some(relevant),'another transaction touches the registry or ledger');
  const found={Transfer:[],Applied:[],Paid:[],PoolReward:[]};
  for(const log of rc.logs??[]) {
    if(!relevant(log.address)) continue;
    const event=events.parseLog(log);
    if(!event) continue;
    check(getAddress(log.address)===(event.name==='Transfer'?registry:ledger),'wrong emitter');
    const encoded=events.encodeEventLog(event.fragment,event.args);
    check(encoded.data===log.data && JSON.stringify(encoded.topics)===JSON.stringify(log.topics),'noncanonical event');
    found[event.name].push(event.args);
  }
  check(found.Transfer.length+found.Applied.length===1 && found.Paid.length<=1 &&
    found.PoolReward.length<=1,'expected one action or transfer');
  const [move]=found.Transfer, [action]=found.Applied, [paid]=found.Paid, [pool]=found.PoolReward;
  if(move) check(move.tokenId===key && move.to!==ZeroAddress &&
    move.from!==move.to && !paid && !pool,'username transfer');
  const read=(executionBlock,executionHash,stateRoot)=>inspectFundsAt(
    {executionBlock,executionHash,stateRoot,localAnvil},record,name,rpc);
  const mint=move?.from===ZeroAddress;
  let before;
  if(mint) {
    const tip={executionBlock:execution.Block-1,executionHash:execution.ParentHash,stateRoot:execution.ParentState,localAnvil};
    for(const [role,slots] of [['CawUsernameRegistration',[2,8]],['FundedNames',[1,2,3,4]]]) {
      const keys=slots.map(slot=>keccak256(concat([word(key),word(slot)])));
      const contract=record.contracts[role];
      const get=await proveSlots(tip,rpc,contract.address.toLowerCase(),contract.runtimeKeccak256,keys);
      check(keys.every(k=>get(k)===0n),'name previously registered or funded');
    }
    before={owner:ZeroAddress,epoch:0n,credit:0n,stake:0n,direct:0n,rewards:0n};
  } else before=await read(execution.Block-1,execution.ParentHash,execution.ParentState);
  const after=await read(execution.Block,execution.Hash,execution.StateRoot);
  const change=delta(before,after);
  let role,operation;
  if(move) {
    check(move.from===before.owner && move.to===after.owner && after.epoch===before.epoch+1n &&
      fields.every(k=>change[k]===0n),'transfer must carry all balances and earnings');
    operation=mint?'register':'transfer'; role=mint?'new name':'transferred name';
  } else {
    check(before.owner===after.owner && before.epoch===after.epoch,'owner or epoch changed');
    const op=Number(action.op), amount=action.amount, payer=action.account===key;
    check(op<operations.length && amount>0n && (!payer || action.epoch===before.epoch),'action');
    operation=operations[op];
    if(op<4) {
      check(payer && !paid && !pool,'unrelated funds action');
      const signed=(op===0||op===3)?amount:-amount;
      check(change.credit===signed && change.stake===(op>=2?-signed:0n) &&
        !change.direct && !change.rewards,'funds delta');
      role='account';
    } else {
      const [fee,direct]=fees[op-4].map(x=>parseEther(x));
      check(amount===fee && pool?.amount===fee-direct && pool.eligibleWeight>0n &&
        (direct ? paid?.amount===direct && !paid.staking && paid.recipient!==action.account : !paid),'fee split');
      if(op===7) check(BigInt(action.target)===paid.recipient,'follow recipient');
      const recipient=paid?.recipient===key;
      check(!recipient || action.targetEpoch===before.epoch,'recipient epoch');
      check(change.stake===0n && change.direct===(recipient?direct:0n) &&
        change.rewards>=0n && change.rewards<=pool.amount &&
        (payer || before.stake===0n ? change.rewards===0n : true) &&
        change.credit===change.direct+change.rewards-(payer?fee:0n),'earnings delta');
      check(payer || recipient || change.rewards>0n,'unrelated name');
      role=payer?'payer':recipient?'recipient':'staker';
    }
  }
  return {name,operation,role,txHash,transactionIndex:Number(rc.transactionIndex),
    block:execution.Block,hash:execution.Hash,parentHash:execution.ParentHash,
    before,after,change,signingEnabled:false};
}
