import {formatEther} from 'ethers';

export function describe(tip,record,name,funds) {
  const lines=[(tip.localAnvil?'Local block ':'Sepolia block ')+tip.executionBlock,'Finalized slot '+tip.finalizedSlot+' · '+tip.participants+'/512 signatures',
    'Execution hash '+tip.executionHash,'State root '+tip.stateRoot];
  if(tip.localAnvil) lines[1]='Local Anvil · assumed header';
  else lines.push('Beacon-roots storage verified');
  if(funds){
    lines.push('@'+name+' · '+record.contracts.FundedNames.address,'Owner '+funds.owner,'Ownership epoch '+funds.epoch);
    for(const [label,value] of [['Available',funds.credit],['Staked',funds.stake],['Lifetime direct',funds.direct],['Lifetime staking',funds.rewards]])
      lines.push(label+' · '+formatEther(value)+' test CAW');
  } else lines.push('No CAW account checked.');
  return lines;
}
