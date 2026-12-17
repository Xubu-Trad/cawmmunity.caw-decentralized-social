// The local trial's account leaves retain touched zero-valued slots. The
// Geth/EELS comparison also derives roots after omitting those zeros.
const roles=['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet'];
function requireEvidence(ok){if(!ok)throw Error('incomplete recovery evidence')}
function pair(view,count){
  requireEvidence(view&&view.contractsMatched===count);
  for(const record of [view.contractRoots,view.gethStorageRoots]){
    requireEvidence(record&&Object.keys(record).length===roles.length);
    for(const name of roles){
      requireEvidence(Object.hasOwn(record,name)&&typeof record[name]==='string'&&/^0x[0-9a-f]{64}$/.test(record[name]));
    }
  }
  return roles.filter(name=>view.contractRoots[name]!==view.gethStorageRoots[name]);
}
export function basis(answer,selected,end,tip){
  const current=answer.Verified;
  requireEvidence(Number.isInteger(selected)&&Number.isInteger(end)&&selected>=4&&selected<=end&&end<=4096);
  requireEvidence(current?.height===end&&current.head===tip&&typeof tip==='string'&&/^0x[0-9a-f]{64}$/.test(tip));
  requireEvidence(answer.AuthorityRecovered===false&&answer.PublicFinality===false&&answer.FullWorldState===false);
  const direct=selected===end;
  const terminalDifference=pair(current,4);
  if(!direct){
    const prior=answer.Earlier;
    requireEvidence(prior?.At===selected&&prior.Derived?.height===selected);
    requireEvidence(prior.EarlierAccountProof===false&&prior.WorldStateProved===false);
  }else requireEvidence(answer.Earlier===undefined);
  return {
    selected:direct?'PROVED_TRIAL_ACCOUNTS':'DERIVED_BY_REPLAY',
    accountProofHeight:end, directProofAtSelection:direct,
    accountProofStorage:'TOUCHED_SLOTS_INCLUDING_ZERO',
    zeroOmittingStorage:'INTERNAL_RECONSTRUCTION_ONLY',
    differentAtSelection:direct?terminalDifference:pair(answer.Earlier.Derived,0),
    differentAtEnd:terminalDifference,
    independentlyAuthenticatedTip:false,fullWorldState:false,
    independentCustodyEstablished:false,signingAuthorityRecovered:false
  };
}
