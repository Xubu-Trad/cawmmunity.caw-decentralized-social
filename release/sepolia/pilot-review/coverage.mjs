// Named evidence, never automatically trusted evidence. The actual evaluator
// sees the exact preparation digest and no policy, reviewer keys or rounds.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {requirements,evaluateStage} from '../review/stage-gate.mjs';
import {decisions} from '../pilot/decisions.mjs';
import {rights} from '../pilot/rights.mjs';
import {reconcileFunding} from '../pilot/package.mjs';
import {questions} from './questions.mjs';

const head='33f64c8aff428106cf64d8d8c50bf042dec5d27e';
const reportTree='daa6efe3ae3ce990b768a8390e5fc4887d2ff565';
const source='43e60b5b6f808963944c7a3ae13064eb0fa97d69';
const tree='6d4bd13eb77f15b552e2623be63669bf5dbb5912';
const packageHash='0ad68d951098761d927c2e2199b5ec70d46592c5e9f72b322f8788073585618b';
const peerHash='d5d8616959ef6436d0c61bc761eabb8e6ddf677fee458fbc06f55edece29d34a';
const controlsHash='6060c514bca4da0b4c199601ad3906deca3f47e135b94440922645d6a7a51d7a';
const byRequirement={
  publicDecisions:['WD-27'],
  reproducibleBuild:['WD-27','ahdmesh'],
  contractsAndAuthority:['WD-27'],
  accountingAndTransfer:['WD-27'],
  browserAndRelay:['ahdmesh','WD-27'],
  deploymentPlan:['ahdmesh','WD-27'],
  reviewDisposition:['ahdmesh','WD-27']
};
const read=f=>readFileSync(new URL(f,import.meta.url));
const hash=x=>createHash('sha256').update(x).digest('hex');
const print=x=>JSON.stringify(x,null,2)+'\n';
const smallNumbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
export function observedText(operator,reported,trial){
  const count=n=>smallNumbers[n]??String(n);
  for(const n of [operator.wholeTrialGas,trial,reported.prerequisiteFailure,reported.skipped])
    assert.ok(Number.isSafeInteger(n)&&n>=0,'review count');
  const gas=n=>n.toLocaleString('en-US');
  const failures=reported.prerequisiteFailure;
  const skips=reported.skipped;
  return {
    gas:gas(operator.wholeTrialGas)+' vs '+gas(trial),
    incomplete:count(failures)+' prerequisite failure'+(failures===1?'':'s')+' and '+count(skips)+' skip'+(skips===1?'':'s')
  };
}
const entries={
  publicDecisions:[
    ['manifesto','r2','rules','trialRules','asset','decision','acceptance'],
    'WD-27 rebuilt the table and original token comparison. No agreement on the 14 choices was reported.',
    'Keep F01–F04 open. The sink, fee recipients, eligible stakes and sale terms materially affect who pays and receives.',
    'Publish each interpretation, compare its affected balances, record dissent and re-evaluate the specific wording.',
    'Independent manifesto readers, authors, prospective buyers, sellers and stakers.'],
  reproducibleBuild:[
    ['manifest','contract','funded','wallet','rights','decision','build','browserLock','consoleLock','registrationLock'],
    'WD-27 verified the clean checkout, three locks, the manifest and the four-artifact file. ahdmesh reports a different Ethrex binary digest with equivalent outcomes.',
    'The pilot and its public evidence report are distinct Git objects. A matching receipt is not a reproducible native executable.',
    'Rebuild independently with pinned compiler, dependencies and source tree. Authenticate toolchain inputs and document any different binaries.',
    'Independent builders on separately controlled installations.'],
  contractsAndAuthority:[
    ['contract','rights','asset','qa','ops'],
    'WD-27 reproduced the authority inventory and token comparison. These cover templates and interfaces.',
    'Approval of a name can convey the entire funded account. Runtime and immutable bindings need their own review. Client, archive and sponsor influence remains.',
    'Compare constructor inputs, immutable references and deployed code. Rehearse each authorized role and record accepted and refused operations with their balance deltas.',
    'Independent contract, token and signature implementation reviewers.'],
  accountingAndTransfer:[
    ['handoff','three1','three2','three3','seed731','seed1653','seed20261214','gas1','gas2','gas3','budget','qa'],
    measured=>'WD-27 matched six outcomes and all three seeded transcripts. The three-name comparison agreed outside gas. Fresh whole-trial gas was '+measured.gas+'.',
    'F01 remains open. Equal totals can conceal stake changes. Historical earnings counters do not create additional credit. Rounding and multiple controllers need review.',
    'Review direct operator transfers, consent for both parties, no eligible pool, conservation through exits, grant exhaustion and alternative distributions.',
    'Independent accounting reviewer and users controlling their own separate names.'],
  browserAndRelay:[
    ['qa','recovery','browser','pending','acceptance'],
    'Neither #82 review supplies an independent browser recovery. WD-27 explicitly left missing-reference and browser checks unrun.',
    'F02 remains open. A local lost-response exercise used one operator. A bounded unsuccessful search is inconclusive.',
    'Recover on another device without the receipt, sponsor database or original site. Verify final state and a permitted exit. Record failures, sponsor custody and real Apple results.',
    'A separate client implementer, two independent relay operators, returning participant and device reviewers.'],
  deploymentPlan:[
    ['budget','plan','ops','execution','offline','preflight','recheck','pending'],
    'ahdmesh matched ordered commitments and the historical funding transition under the stated anchor. WD-27 covered local cost measurement only.',
    'A historical deposit supplies no current nonce, consent or inclusion guarantee. Archive custody, first trust and wallet backup remain unresolved.',
    'Verify an independently authenticated starting point, fork limits, spending by payer and a disposable offline return. Obtain private owner backup confirmation before any future separate authorization.',
    'Independent consensus and execution operators, deployment reviewer and owner.'],
  reviewDisposition:[
    ['manifest','report','qa','stage','rules','acceptance'],
    'Both public reviews apply to the exact report head. The public archive and both comment texts were checked. The original private harness remains unavailable.',
    measured=>'Receipt changes accepted only within tested scope. Retain smaller gas cases, '+measured.incomplete+'. No release policy, key authentication or approval rounds are provided.',
    'Publish a disposition for each disagreement. Have reviewers separately authenticate policy, keys, artifacts and previous stage, then run the existing evaluator on their own inputs.',
    'Independent reviewers agreed for this package only. No permanent protocol role is created.']
};

export function identity(gitDir,files){
  const git=(...args)=>execFileSync('git',['-C',gitDir,...args],{encoding:'utf8',maxBuffer:4*1024*1024}).trimEnd();
  assert.equal(git('rev-parse',head+'^{tree}'),reportTree,'review tree');
  assert.equal(git('rev-parse',head+'^'),source,'source');
  assert.equal(git('rev-parse',source+'^{tree}'),tree,'source tree');
  const lookup=new Map(git('ls-tree','-r',head).split('\n').map(line=>{
    const [info,name]=line.split('\t');
    return [name,info.split(' ')[2]];
  }));
  for(const {path,blob} of files){
    assert.equal(lookup.get(path),blob,'not in reviewed tree: '+path);
  }
}

export function catalog(){
  const paths={
    manifesto:'sources/primary/manifesto-pinned.md',r2:'sources/primary/r2-message.txt',
    consoleLock:'integration/local-console/package-lock.json',
    registrationLock:'integration/local-console/registration/package-lock.json'
  };
  for(const [key,path] of Object.entries({
    manifest:'pilot/manifest.json',report:'pilot/REPORT.md',rules:'review/rules-v1.md',trialRules:'pilot/RULES.md',
    acceptance:'review/acceptance.md',contract:'review/contracts.json',stage:'review/stage-gate.mjs',
    funded:'review/manifest.json',wallet:'browser/adapter/manifest.json',build:'funded-build.json',
    ops:'pilot/OPERATIONS.md',browserLock:'browser/package-lock.json',plan:'pilot/plan.mjs',
    recovery:'browser/pilot/rescue.mjs',browser:'browser/pilot/check.py'
  }))paths[key]='release/sepolia/'+path;
  for(const key of 'asset handoff three1 three2 three3 gas1 gas2 gas3 seed731 seed1653 seed20261214 budget qa execution offline preflight recheck pending artifacts'.split(' '))
    paths[key]='release/sepolia/pilot/results/'+key+'.json';
  const files={},raw={};
  for(const [id,path] of Object.entries(paths)){
    const bytes=read('../../../'+path);
    raw[id]=bytes;
    files[id]={path,sha256:hash(bytes),bytes:bytes.length,blob:createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')};
  }
  return {raw,files};
}

export function tie(raw,peers){
  assert.equal(hash(raw.manifest),packageHash);
  assert.equal(hash(peers),peerHash);
  const j=k=>JSON.parse(raw[k]);
  const m=j('manifest'),p=JSON.parse(peers);
  assert.equal(p.report,head);
  assert.equal(p.source,source);
  assert.equal(p.tree,tree);
  assert.equal(m.sourceCommit,source);
  assert.equal(m.sources.tree,tree);
  assert.equal(m.checks.maxApprovedWei,'0');
  assert.equal(m.checks.funding.startingRootIndependentlyAuthenticated,false);
  for(const key of ['signatureRequested','deploy','broadcast','publication'])assert.equal(m[key],false,key);
  for(const [k,ref] of Object.entries({funded:'funded',wallet:'wallet',contract:'contractRecord'}))
    assert.equal(hash(raw[k]),m.retained[ref],k);
  assert.equal(hash(raw.manifesto),p.primary.manifestoSha256);
  assert.equal(hash(raw.r2),p.primary.readingSha256);
  const d=decisions(),a=rights();
  assert.equal(hash(print(d)),m.checks.decisionTable);
  assert.equal(hash(print(a)),m.checks.interfaceRights);
  const calls=Object.values(a.surface).flatMap(r=>r.writes.map(w=>w.signature));
  assert.equal(calls.length,16);
  assert.equal(new Set(calls).size,14);
  assert.equal(a.runtimeChecked,false);
  assert.equal(j('qa').local.handoffSha256,hash(raw.handoff));
  const h=j('handoff');
  assert.deepEqual(h.outcomes.map(x=>x.withdrawn),m.checks.handoff.withdrawals);
  assert.equal(h.bindingTermsEnforced,false);
  for(const x of h.outcomes)assert.equal(BigInt(x.withdrawn),BigInt(x.actual.credit)+BigInt(x.actual.stake));
  const b=j('budget');
  assert.equal(b.costs.wholeTrial.measured,89528086);
  assert.equal(b.maximumApprovedWei,'0');
  assert.equal(b.broadcastEnabled,false);
  assert.equal(j('recheck').block,12340203);
  assert.equal(j('recheck').allAbsent,true);
  reconcileFunding(j('offline'),j('execution'));
  const trial=j('asset');
  assert.equal(trial.behavior.zeroRejected&&trial.behavior.delegatedZeroRejected,true);
  assert.equal(trial.facts.supply,trial.behavior.supplyAfter);
  assert.equal(trial.ruleAccepted,false);
  assert.equal(trial.facts.externalRootAuthenticated,false);
  assert.equal(d.acceptance.length,12);
  assert.ok(d.acceptance.every(r=>r.publicStatus==='NOT_RUN'));
  const stage=evaluateStage(packageHash);
  assert.equal(stage.stage,'PREPARATION');
  assert.deepEqual(stage.outstanding,requirements.REVIEWED_CANDIDATE);
  assert.deepEqual(Object.keys(entries),stage.outstanding);
  assert.deepEqual(questions.map(r=>r[0]),d.decisions.map(x=>x.id));
  return {stage,d,a,p,m};
}
export function assemble(){
  const {raw,files}=catalog();
  const {stage,d,a,p,m}=tie(raw,read('checked-peer.json'));
  for(const [name,out] of [['decision',d],['rights',a]])
    files[name]={recompute:'node release/sepolia/pilot/'+(name==='decision'?'decisions':'rights')+'.mjs',sha256:hash(print(out))};
  const evidence=ids=>ids.map(id=>{assert.ok(files[id],id);return {id,sha256:files[id].sha256};});
  const links=id=>byRequirement[id].map(login=>{
    const item=p.comments.find(c=>c.login===login);
    assert.ok(item);
    const url='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-'+item.id;
    return {login,url,body:item.lfBodySha256};
  });
  const operator=p.comments.find(c=>c.login==='WD-27').reviewerReported;
  const trial=JSON.parse(raw.budget).costs.wholeTrial.measured;
  assert.equal(operator.comparisonGas,trial);
  const reported=p.comments.find(c=>c.login==='ahdmesh').reviewerReported;
  const bytes=read('controls.json');
  assert.equal(hash(bytes),controlsHash);
  const result=JSON.parse(bytes);
  const sum=key=>result.blocks.reduce((n,r)=>n+r[key].length,0);
  assert.equal(sum('transactionsRejected'),p.archive.controls.transactions.length);
  assert.equal(sum('receiptChangesRejected'),p.archive.controls.paired.length);
  assert.equal(result.privateHarnessRerun,false);
  assert.equal(result.peerBoundaryInputs,'NOT_SUPPLIED');
  const measured=observedText(operator,reported,trial);
  const prose=x=>typeof x==='function'?x(measured):x;
  const coverage=Object.entries(entries).map(([id,[items,independent,open,next,reviewers]])=>({
    id,status:'INCOMPLETE',head,packageSha256:packageHash,evidence:evidence(items),peerRecordSha256:peerHash,
    independent:prose(independent),reviewSources:links(id),open:prose(open),next,reviewers,acceptedArtifactSha256:null
  }));
  const rows=body=>body.toString().split('\n').filter(line=>/^\| [0-9]{2} · /.test(line)).map(line=>line.split('|').slice(1,-1).map(s=>s.trim()));
  const canonical=rows(raw.rules),pilot=rows(raw.trialRules);
  assert.equal(canonical.length,14);
  assert.equal(pilot.length,14);
  const choices=questions.map(([id,files,alternative,economics,authority,objection,recommendation],i)=>{
    assert.equal(canonical[i][0],id+' · '+d.decisions[i].reference);
    assert.ok(pilot[i][0].startsWith(id+' · '));
    assert.equal(d.decisions[i].status,'OPEN');
    return {id,source:canonical[i][0],primary:pilot[i][0],current:pilot[i][1],
      alternative,economics,authority,objection,recommendation,evidence:evidence(files),
      disposition:'OPEN',application:'LOCAL_TRIAL_ONLY',accepted:false};
  });
  return {schema:'community-caw/coverage/1',report:head,reportTree,source,tree,stage,
    status:'INCOMPLETE',label:'Evidence index only. No authenticated rounds supplied.',
    claims:{candidateChanged:false,operatorIndependence:false,publicDeployment:false,approvedWei:m.checks.maxApprovedWei},
    peerRecordSha256:peerHash,peers:p.comments,coverage,choices,publicAcceptance:d.acceptance,
    evidenceMethod:{
      attributed:{wholeTrialGas:'WD-27',prerequisiteFailure:'ahdmesh',skipped:'ahdmesh'},
      recounted:{matrixRows:p.archive.rows,archive:p.archive.sha256},
      recomputed:{controlsHash,transactions:sum('transactionsRejected'),paired:sum('receiptChangesRejected'),
        localBoundaryCases:Object.keys(result.localBoundaryRoots).length},
      peerBoundaryInputs:result.peerBoundaryInputs,privateHarnessRerun:result.privateHarnessRerun
    },
    comparisonOnly:{costs:m.checks.gasCeiling,localWholeTrial:trial,secondWholeTrial:operator.wholeTrialGas,
      difference:operator.wholeTrialGas-trial,reviewerPrerequisiteFailure:reported.prerequisiteFailure,reviewerSkipped:reported.skipped,
      earlierBuilderObservations:JSON.parse(raw.qa).earlierRunObservations.length},
    artifacts:files};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,3,'pass path to local Git clone containing the unchanged #82 report and source commits');
  const table=assemble();
  identity(process.argv[2],Object.values(table.artifacts).filter(x=>x.path));
  process.stdout.write(print(table));
}
