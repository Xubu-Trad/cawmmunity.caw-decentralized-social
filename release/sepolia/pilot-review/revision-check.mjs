// Compare frozen Git objects and evidence. No network, writes, RPC, signatures or deployment.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {assemble,identity} from './coverage.mjs';
import {validate as grants} from './limits/compare.mjs';

const digest='9d5b3678e221300ff4a6ebdcef38833c2bf7109d312b1906f88f620af565a55b';
const local=p=>readFileSync(new URL(p,import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex');
const print=x=>JSON.stringify(x,null,2)+'\n';
export function pins(bytes=local('./revisions.json')){
  assert.equal(sha(bytes),digest,'release comparison list changed');
  return JSON.parse(bytes);
}
export function verifyComment(comment){
  const ref=pins().q10Response;
  assert.equal(comment.id,ref.comment);
  assert.equal(comment.user.login,ref.account);
  assert.equal(sha(comment.body.replaceAll('\r\n','\n')),ref.sha256LF);
  assert.ok(comment.body.includes(ref.source));
  return 'public comment bytes matched';
}

export function gitReader(folder){
  const git=(...args)=>execFileSync('git',['--no-replace-objects','-C',folder,...args],
    {maxBuffer:4*1024*1024,env:{...process.env,GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'}});
  const text=(...args)=>git(...args).toString('utf8').trimEnd();
  return {
    identify:rev=>text('log','-1','--no-show-signature','--format=%H %T %P',rev),
    changes:(parent,rev)=>text('diff-tree','-r','--no-commit-id','--no-renames','--name-status',parent,rev).split('\n'),
    read:(rev,p)=>git('cat-file','blob',rev+':'+p)
  };
}

export function collect(reader){
  const d=pins();
  const data={};
  const changes={};
  for(const {pr,source,tree,parent,paths,changed,evidence} of d.revisions){
    assert.equal(reader.identify(source),[source,tree,parent].join(' '),'review revision #'+pr);
    const files=Object.keys(changed);
    assert.equal(files.length,paths);
    assert.deepEqual(reader.changes(parent,source).sort(),files.map(f=>'A\t'+f).sort(),'changed files #'+pr);
    data[pr]={}; changes[pr]=files.length;
    for(const f of files){
      const value=reader.read(source,f);
      assert.equal(sha(value),changed[f],'review file '+f);
      if(Object.hasOwn(evidence,f)){
        assert.equal(sha(value),evidence[f]);
        if(f.endsWith('.json'))data[pr][f.split('/').at(-1)]=JSON.parse(value);
      }
    }
    for(const f of Object.keys(evidence))assert.equal(evidence[f],changed[f]);
  }
  return {data,changes};
}

export function compare(report,data,closing){
  const d=pins(),row=n=>d.revisions.find(a=>a.pr===n);
  assert.equal(sha(print(report)),d.originalReview,'unchanged #82 evidence');
  assert.equal(report.report,d.base);assert.equal(report.reportTree,d.reportTree);
  assert.equal(report.source,d.source);
  assert.equal(report.stage.stage,'PREPARATION');
  assert.equal(report.stage.outstanding.length,7);
  assert.equal(report.choices.length,14);
  assert.ok(report.choices.every(q=>!q.accepted&&q.disposition==='OPEN'));
  assert.equal(sha(closing),d.grants);
  grants(closing);
  const consent=data[83]['results.json'],history=data[87]['history.json'];
  const replay=data[85]['result.json'],peer=data[86]['checked-peer.json'];
  const capacity=data[87]['expected.json'],recovery=data[88]['expected.json'];
  const refused=data[89]['expected.json'],fees=data[90]['expected.json'];
  assert.equal(consent.fourSha256,d.compiledSha256);
  assert.equal(consent.production,false);
  assert.equal(consent.count,38);
  assert.equal(consent.output.length,38);
  assert.equal(refused.parent,row(83).source);
  assert.equal(refused.baseline,row(83).evidence['experiments/funded-consent/results.json']);
  assert.equal(refused.observations.length,30);
  assert.deepEqual(consent.output.filter(x=>x.outcome==='REFUSED').map(x=>[x.label,x.rule]),
    refused.observations.map(x=>[x.label,x.rule]));
  assert.equal(refused.clearance.length,2);
  assert.ok(refused.clearance.every(x=>x.cancelled&&x.perNameSurvivedCancellation&&x.allowanceSurvivedCancellation&&
    x.separateStandingPermission&&x.allThreeClearedExplicitly&&x.directTransferStillPossible));
  assert.equal(peer.report,d.base);
  assert.equal(peer.archive.linkedResultSha256,row(85).evidence['release/sepolia/replay/dimensions/result.json']);
  assert.deepEqual([peer.archive.rejected82,peer.archive.rows,peer.archive.sharedRejected82],[94,96,42]);
  assert.equal(peer.archive.privateHarnessRerun,false);
  assert.equal(peer.archive.externalReviewOfNewGasCheck,false);
  assert.deepEqual(replay.receiptAndChargeEngines,['Geth','EELS']);
  assert.equal(replay.additionalPayloadOnly,'Ethrex');
  assert.deepEqual(replay.totals,{matched:1028,successful:982,reverted:46,logs:2455});
  assert.equal(replay.consecutiveBlocks,4);
  assert.equal(replay.carriedTransitions,3);
  assert.equal(replay.conditionalOnPinnedHeaders,true);
  assert.equal(replay.independentOperator,false);
  assert.equal(replay.checkpointProvenance,false);
  assert.equal(replay.publicCawState,false);
  assert.equal(capacity.revision,d.source);
  assert.equal(capacity.tree,report.tree);
  assert.equal(capacity.artifactSha256,d.compiledSha256);
  assert.equal(capacity.chainId,31337);
  assert.equal(capacity.block,history.signed.block);
  assert.equal(capacity.hash,history.signed.hash);
  assert.equal(capacity.observedRules.headerGasLimit,history.signed.gasLimit);
  assert.equal(history.initialTrustEstablished,false);
  assert.equal(history.independentControlEstablished,false);
  assert.equal(history.pendingNonceVerified,false);
  assert.equal(history.broadcastEnabled,false);
  assert.equal(history.approvedWei,'0');
  assert.equal(capacity.spendingApprovedWei,'0');
  assert.equal(history.knownAccountWei,'2500000000000000000');
  const budgets=[];
  for(const c of capacity.costModel.cases){
    const price=BigInt(c.assumedWeiPerGas);
    const roles={};
    for(const r of c.roles){
      assert.equal(BigInt(r.maximumWei),price*BigInt(r.limit));
      assert.equal(BigInt(r.measuredWei),price*BigInt(r.measuredGas));
      roles[r.role]=BigInt(r.maximumWei);
    }
    assert.equal(BigInt(c.coreReserveAfterWei),BigInt(history.knownAccountWei)-roles.deployer);
    assert.equal(c.coreCoveredAtModel,BigInt(c.coreReserveAfterWei)>=0n);
    assert.equal(BigInt(c.separatelyAvailablePerSponsorWei),roles.sponsored);
    assert.equal(BigInt(c.bothSponsorsStandbyWei),2n*roles.sponsored);
    budgets.push([String(price),c.coreReserveAfterWei,String(roles.participantWallet),String(roles.sponsored)]);
  }
  assert.equal(recovery.checks.length,18);
  assert.equal(recovery.originalReferenceRequired,false);
  assert.equal(recovery.originalSellerAuthorizedAfterTransfer,false);
  assert.equal(recovery.automaticResend,false);
  assert.equal(recovery.localPayerChanged,true);
  assert.equal(recovery.publicAcceptance,'NOT_RUN');
  const {before,after}=recovery.stages;
  for(const cut of [before,after]){
    assert.equal(cut.earlierSearch.status,'INCOMPLETE');
    assert.equal(cut.earlierSearch.resend,false);
  }
  const first=before.snapshots.at(-1),last=after.snapshots.at(-1);
  assert.equal(BigInt(first.credit)+BigInt(first.stake),BigInt(last.walletTokens));
  assert.equal(last.credit,'0');assert.equal(last.stake,'0');
  assert.equal(last.rewards,first.rewards);
  assert.equal(last.direct,first.direct);
  assert.equal(fees.runtime,JSON.parse(closing).testRuntime);
  assert.deepEqual([fees.attempts,fees.refusals],[164,47]);
  assert.ok(fees.result.names.tiers.every(t=>t.supplyChange==='0'&&t.debited===t.sinkGain));
  for(const study of [fees,recovery,capacity,refused])assert.equal(study.publicTransactions,0);
  assert.equal(fees.independentOperators,false);
  assert.equal(recovery.independentOperators,false);
  return {budgetColumns:['capWeiPerGas','coreBalanceAfterWei','separateParticipantWei','eachSponsorWei'],
    budgets,closingRecovery:last.walletTokens,grantsCountedSeparately:true};
}

export function assess(folder,feedback) {
  const report=assemble();
  identity(folder,Object.values(report.artifacts).filter(x=>x.path));
  const {data,changes}=collect(gitReader(folder));
  const result=compare(report,data,local('./limits/grants.json'));
  const q10=feedback?verifyComment(JSON.parse(readFileSync(feedback))):'NOT_RUN';
  return {status:'PASS_WITHIN_SCOPE',scope:'pinned inputs and comparisons only',
    preparation:report.stage.stage,packageSha256:report.stage.packageSha256,
    reviewList:digest,changedFilesByReview:changes,
    unchangedSource:report.source,unchangedReport:report.report,
    open:report.stage.outstanding,choices:report.choices.map(q=>[q.id,q.disposition]),
    q10,operatorIndependence:false,publicExercises:report.publicAcceptance,
    signing:false,transactions:0,spendingApprovedWei:'0',...result};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  assert.ok([3,4].includes(process.argv.length),'provide path to complete Git clone and optional public #83 comment JSON');
  process.stdout.write(print(assess(process.argv[2],process.argv[3])));
}
