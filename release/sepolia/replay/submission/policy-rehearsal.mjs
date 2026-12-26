// Local rehearsal only. This program cannot read an endpoint, packet,
// signature or user-supplied file. Show costs and the *prior* receipt.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {policyCheck,variants} from './resume-policy.mjs';

export function rehearse(read){
  const client=policyCheck(read);
  const views=[],probes=[];
  for(const i of [20,22,33])for(const label of variants){
    if(i===20&&label==='different-delegate')continue;
    const {record,held,contexts,samples}=client.begin(i,label);
    const {q,policy,screen,replacement}=client.resume(i,label,samples,held,record);
    assert(replacement.status==='UNKNOWN'&&replacement.mayResend===false);
    for(const ctx of contexts){
      const sample=samples[ctx.step];
      if(sample)probes.push({index:i,label,...ctx,output:sample.output});
    }
    views.push({index:i,label,review:q.review,wallet:q.scope.kind,
      chain:q.scope.chain,application:q.scope.target,scope:q.scope.scope,
      deadlineExclusive:q.scope.deadlineExclusive,existingAccounts:q.scope.existing,
      reviewedAction:q.scope.terms,feeQuote:q.scope.quoted,
      afterTimeout:replacement.label,policy,heldReceipt:screen.selected,
      trialDebitAtoms:screen.chargedAtoms,creditedAtoms:screen.creditedAtoms,
      remainderAtoms:screen.remainderAtoms,result:screen.afterPrefix});
  }
  return {scope:'OFFLINE_POLICY_EXERCISE',receiptSource:'THREE_PRIOR_E01_ATTEMPTS',
    walletPolicy:'INVENTED_TEST_DOUBLE',authorityProved:false,mayResend:false,
    canonicalInclusion:false,publicFunds:false,views,probes};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert(process.argv.length===2||process.argv.length===3&&process.argv[2]==='--controls');
  const {probes,...display}=rehearse(n=>readFileSync(new URL('./'+n,import.meta.url)));
  console.log(JSON.stringify(process.argv[2]?probes:display,null,2));
}
