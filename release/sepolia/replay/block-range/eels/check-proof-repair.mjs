// Driver for two retained, already mined LOCAL trials. Only the driver
// holds the comparison frames and complete receipt histories. The executable
// proof reader gets four account paths, headers and raw transaction groups.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempDisposableSync,readFileSync,statSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {openFragments} from '../../fragments/store.mjs';
import {file} from '../logbook/private-files.mjs';
import {encode,put} from '../logbook/adopt-fixture.mjs';
import {fragments} from '../logbook/fragment-fixture.mjs';
import {recover,bindingOf} from '../logbook/recover.mjs';
import {transfer} from '../logbook/verify.mjs';
import {trialRequests,verifyTrial} from '../logbook/inventory.mjs';
import {answer} from '../state/project.mjs';
import {mapping,data} from '../state/trie.mjs';

const here=p=>fileURLToPath(new URL(p,import.meta.url));
const receiver=here('proof-repair.mjs');
export function trial(name,source,packetPath,state){
  const roles=JSON.parse(file(join(source,name,'roles')));
  const tip=JSON.parse(readFileSync(here('results/'+name+'.json'))).terminalHash;
  const pins={end:170,tip,binding:bindingOf(roles)};
  const files=['blocks','receipts','proofs'].map(n=>file(join(source,name,n+'.ndjson')));
  const {headers,paths}=fragments({files,options:pins});
  const packet=JSON.parse(file(packetPath));
  assert.equal(packet.schema,'community.caw/local/block-range/1');
  assert.equal(packet.blocks.length,170);
  assert.equal(packet.blocks.at(-1).header.hash,tip);
  const groups=packet.blocks.map(row=>row.entries.map(x=>x.raw));
  assert.equal(groups[19].length,1);
  const book=recover(files,{...pins,points:[19,20,97,170]});
  const handoff=transfer(book,19,20);
  const {ID,To}=book.views.get(20).transfers.at(-1);
  const ownerSlot='0x'+mapping(data(ID,32),2n).toString('hex');
  return {name,headers,paths,pins,roles,files,groups,ownerSlot,handoff,book,ID,To,
    table:n=>file(join(state,name+'-'+n+'.json'))};
}

// At height 97 separate only the account proofs from a held capture.
// At 170 use the original ordinary account responses directly.
export function programs(t,n){
  if(n===170)return t.paths;
  const [,,nodes]=JSON.parse(t.table(n));
  const source=openFragments([{nodes,code:[]}]);
  return t.roles.map(([address])=>source.proofOnly(t.headers[n-1].stateRoot,address).proof);
}

function exercise(t,other,point,isolated){
  const task=mkdtempDisposableSync(join(tmpdir(),'trial-job-'));
  try{
    const root=task.path,inside=join(root,'incoming');
    mkdirSync(inside,{mode:0o700});
    const pins={...t.pins,point};
    const putPart=(name,rows)=>put(join(inside,name+'.ndjson'),encode(rows));
    const clear=name=>unlinkSync(join(inside,name+'.ndjson'));
    const query=join(root,'queries.ndjson'),result=join(root,'answer.ndjson');
    const invoke=(mode,status=0,binding=pins.binding)=>{
      const argv=[isolated?here('offline-job.mjs'):receiver,mode,root,String(point),'170',pins.tip,binding];
      const env=Object.fromEntries(['CAW_EELS_PYTHON','CAW_EELS_SOURCE'].map(k=>[k,process.env[k]]));
      const r=spawnSync(process.execPath,argv,{cwd:root,env,timeout:240000,maxBuffer:65536});
      assert(!r.error&&!r.signal&&r.status===status);
      if(status){
        assert(!r.stdout.length&&/^INCOMPLETE/.test(r.stderr)&&!/0x|trial-job|Traceback/.test(r.stderr));
        return;
      }
      const result=JSON.parse(r.stdout);
      assert.equal(result.outerReaderIsolated===true,isolated);
      return result;
    };
    const respond=(mode,requests)=>{
      put(query,encode(requests));
      const status=invoke(mode);
      assert.equal(status.executedThrough,point);
      assert.equal(status.headersChecked,170);
      assert.equal(status.isolated,isolated);
      assert.equal(status.selected,requests.reduce((n,q)=>n+q.params[1].length,0));
      assert.equal(statSync(result).mode&0o777,0o600);
      const raw=file(result);
      unlinkSync(query);unlinkSync(result);
      return raw;
    };
    const expectRefusal=(mode,binding)=>{
      invoke(mode,2,binding);
      assert(!existsSync(result));
    };
    const groups=t.groups.slice(0,point);
    const inputs=groups.filter((g,i)=>g.length&&i!==19);
    const anchors=programs(t,point);
    assert(anchors.length===4&&anchors.every(p=>p.storageProof.length===0));
    putPart('headers',t.headers.map(h=>({...h,transactions:[]})).reverse());
    for(const side of [0,1])putPart('part-'+side,inputs.filter((_,k)=>k%2===side)
      .reverse().map(result=>({id:42,jsonrpc:'2.0',result})));
    const missing=invoke('--plan');
    assert.deepEqual(missing.missing,[{block:20,hash:t.headers[19].hash}]);
    const first=trialRequests(t.files,[],pins);
    const base=first.find(q=>q.params[0]===t.roles[1][0]&&q.params[1].includes(t.ownerSlot));
    const one=[{...base,params:[base.params[0],[t.ownerSlot],base.params[2]]}];
    put(query,encode(one));
    putPart('accounts',anchors);
    expectRefusal('--answer');
    putPart('part-2',[other.groups[19]]);
    expectRefusal('--answer');clear('part-2');
    putPart('part-3',[groups[19]]);
    assert.deepEqual(invoke('--plan').missing,[]);
    clear('accounts');putPart('accounts',programs(t,point===97?170:97));
    expectRefusal('--answer');clear('accounts');
    putPart('accounts',anchors);
    if(point===97){
      const later=t.groups.slice(point).find(g=>g.length);
      assert(later);
      putPart('part-4',[later]);expectRefusal('--answer');clear('part-4');
      const chain=structuredClone(t.headers);
      chain.at(-1).parentHash=chain.at(-2).parentHash;
      clear('headers');putPart('headers',chain);
      expectRefusal('--answer');clear('headers');
      putPart('headers',t.headers.map(h=>({...h,transactions:[]})));
    }
    expectRefusal('--answer',other.pins.binding===pins.binding?'0'.repeat(64):other.pins.binding);
    unlinkSync(query);

    // Generate the full route from nothing. Remove exactly the transferred
    // owner's slot and require a second, single-slot repair.
    put(query,encode(first));
    expectRefusal('--answer'); // retained local zero must not cross into the ordinary reader
    unlinkSync(query);
    const results=[respond('--trial-answer',first)];
    const second=trialRequests(t.files,results,pins);
    if(second.length)results.push(respond('--trial-answer',second));
    assert.deepEqual(trialRequests(t.files,results,pins),[]);
    const rows=Buffer.concat(results).toString().trim().split('\n').map(line=>JSON.parse(line));
    let removed=0;
    for(const row of rows)if(row.address===t.roles[1][0]){
      row.storageProof=row.storageProof.filter(x=>{
        if(x.key!==t.ownerSlot)return true;
        removed++;return false;
      });
    }
    assert.equal(removed,1);
    const partial=encode(rows);
    assert.throws(()=>verifyTrial(t.files,[partial],pins),/missing/);
    const retry=trialRequests(t.files,[partial],pins);
    assert.equal(retry.length,1);
    assert.deepEqual(retry[0].params,one[0].params);
    const owner=respond('--answer',retry);
    const actual=JSON.parse(owner);
    assert.equal(actual.storageProof.length,1);
    assert.equal(actual.storageProof[0].key,t.ownerSlot);
    const expected=t.book.views.get(point).records.get(t.ID);
    assert.equal(BigInt(actual.storageProof[0].value),BigInt(expected.owner));
    const audit=verifyTrial(t.files,[partial,owner],pins);
    assert(audit.totalsMatch&&audit.allReceiptNamesCompared);
    assert.deepEqual(trialRequests(t.files,[partial,owner],pins),[]);

    // Verification is complete. Compare bytes against the earlier full
    // controls only now. The operator may not replace an existing answer.
    const control=t.table(point);
    assert(owner.equals(answer(control,pins,retry).raw));
    assert(results[0].equals(answer(control,pins,first).raw));
    if(second.length)assert(results[1].equals(answer(control,pins,second).raw));
    put(query,encode(one));put(result,owner);invoke('--answer',2);
    assert(file(result).equals(owner));
    return {point,headersChecked:170,blocksExecuted:point,rawTransactions:groups.flat().length,
      laterBodiesGiven:0,suppliedStoragePaths:0,suppliedReceiptsToExecution:0,
      ordinaryAccountPaths:4,transferGapLocated:true,wrongHistoryRefused:true,
      wrongAccountHeightRefused:true,missingBodyRefused:true,wrongBindingRefused:true,
      localZerosRefusedByOrdinaryMode:true,existingOutputPreserved:true,
      ...(point===97?{laterBodyRefused:true,brokenLaterLinkRefused:true}:{}),
      inventoryRounds:results.length,storagePathsChecked:audit.checkedSlots,
      localZeros:audit.retainedZeroRecords,namesCompared:audit.registeredAtPoint,
      ownerRemoved:true,partialHoldingsRefused:true,ownerOnlyReplacement:1,
      ownerMatchesReceipts:true,stillWithTransferRecipient:expected.owner===t.To,
      totalsMatch:true,exactProofResponsesMatched:true};
  }finally{task.remove()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)try{
  const args=process.argv.slice(2);
  const isolated=args[0]==='--isolated';
  if(isolated)args.shift();
  assert.equal(args.length,4);
  const [source,packetA,packetB,state]=args.map(p=>resolve(p));
  const trials=[trial('first',source,packetA,state),trial('second',source,packetB,state)];
  assert.notEqual(trials[0].pins.tip,trials[1].pins.tip);
  const results=trials.map((t,i)=>({trial:t.name,transfer:t.handoff,
    views:[97,170].map(n=>exercise(t,trials[1-i],n,isolated))}));
  console.log(JSON.stringify({scope:'LOCAL_MISSING_STORAGE_PATHS_FROM_PREFIX',isolated,
    operatorCount:1,independentCustody:false,authenticatedTipProvenance:false,fullWorldState:false,
    publicFinality:false,signingPowerRecovered:false,writeEnabled:false,publicReleaseReady:false,
    results},null,2));
}catch{
  console.error('INCOMPLETE. Check the retained trials, private inputs, earlier comparison and EELS setup.');
  process.exitCode=2;
}
