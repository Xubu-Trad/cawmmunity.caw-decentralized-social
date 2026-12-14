// Local rehearsal only, with the same Anvil-specific proof reader as the
// existing receipt path. A balance snapshot is not part of the signed call.
import {formatEther,id,concat,keccak256} from 'ethers';
import {inspectFundsAt} from '../../../../integration/local-console/registration/verified-funds.mjs';
import {encodeHeader} from '../../../../integration/local-console/registration/single-post-proof.mjs';
import {word,proveSlots} from '../../observer/state.mjs';
import {chain,requireOk} from '../adapter/wallet.mjs';

const amount=value=>formatEther(value).replace(/\.0$/,'')+' tCAW';

export function inventory(funds,liquid){
  const {credit,stake,rewards,direct}=funds;
  const pending=credit-liquid;
  requireOk([credit,stake,rewards,direct,liquid,pending].every(x=>typeof x==='bigint' && x>=0n)
    && pending<=rewards,'Inconsistent reward proof.');
  return {
    figures:[credit,stake,direct,rewards,liquid].join('/'),
    lines:[
      'Moving with the name · '+amount(credit+stake),
      'Available · '+amount(credit)+' (includes '+amount(pending)+' unsettled)',
      'Staked · '+amount(stake),
      'Lifetime earnings · '+amount(direct)+' direct and '+amount(rewards)+' staking. Already accounted for.',
      'Personal wallet assets stay with you.'
    ]
  };
}

export async function assets(record,rpc,request){
  const b=await rpc('eth_getBlockByNumber',['latest',false]);
  encodeHeader(b);
  const tip={executionHash:b.hash,executionBlock:Number(b.number),stateRoot:b.stateRoot,localAnvil:true};
  const funds=await inspectFundsAt(tip,record,request.name,rpc);
  requireOk(funds.owner===record.contracts.FundedWallet.address && funds.epoch===BigInt(request.epoch),
    'Ownership changed. Review again.');
  const ledger=record.contracts.FundedNames;
  const slot=keccak256(concat([id(request.name),word(1)]));
  const get=await proveSlots(tip,rpc,ledger.address.toLowerCase(),ledger.runtimeKeccak256,[slot]);
  const result=inventory(funds,get(slot));
  requireOk(await rpc('eth_chainId',[])===chain &&
    (await rpc('eth_getBlockByNumber',['latest',false])).hash===b.hash,'Chain moved. Review again.');
  result.lines.push('Local block '+tip.executionBlock+' · Amounts may change before inclusion. Your signature transfers the whole name.');
  return result;
}

export async function confirmAssets(snapshot,record,rpc,request){
  if(request.op!=='move')return;
  const current=await assets(record,rpc,request);
  requireOk(snapshot && snapshot.figures===current.figures,
    'Amounts changed. Discard this review and check the transfer again.');
}
