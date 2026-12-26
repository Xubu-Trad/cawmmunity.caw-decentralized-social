// Local reproduction only. Use the two originally retained histories, not
// regenerated headers, and never count this single machine as two operators.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,mkdirSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {networkInterfaces,tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {rawData,produce,endpoint} from './custody-archive-fixture.mjs';
import {replies} from './custody-sample.mjs';
import {capture} from './custody-source-check.mjs';
import {main as outside} from './custody-reference.mjs';
import {one,put,pin,bytes,encode} from './range-reader.mjs';
import {blocks} from './associated-drill.mjs';
import {captureBodies} from './body-capture.mjs';
import {privateStep} from './range-drill.mjs';
const path=k=>fileURLToPath(new URL(k,import.meta.url));
const rnd=()=>randomBytes(32).toString('hex');
const json=p=>JSON.parse(one(p,1<<20));
let stage='arguments';

function check(mode,inputs,dir,rest=[],query='',refuse=false){
  mkdirSync(dir,{mode:0o700});
  const p=spawnSync('python3',['-I','-B',path('range-room.py'),mode,...inputs,dir,...rest],
    {input:query,env:{PATH:process.env.PATH},encoding:'utf8',timeout:360000});
  assert(!/nightjar|mist|[a-f0-9]{40}/.test(p.stdout+p.stderr),'private details');
  if(refuse){
    assert(p.status===2&&!p.stdout&&p.stderr.startsWith('INCOMPLETE.')&&
      readdirSync(dir).length===0,'no output under incomplete evidence');
    return;
  }
  assert(p.status===0&&!p.stderr,'two-state room '+mode);
  const report=JSON.parse(p.stdout);
  assert(!report.independentCustody&&!report.publicFinality&&!report.transactionReplay);
  return report;
}

async function storeBodies(work,src,tools){
  const [serve,decode]=tools;
  const previous=await blocks(serve,src,async(rpc,stop,port)=>{
    let stopped=false;
    await assert.rejects(captureBodies('start','170',work,decode,async(method,params)=>{
      if(method==='eth_getBlockByNumber'&&params[0]==='0x10'){stopped=true;await stop()}
      return rpc(method,params);
    }));
    assert(stopped&&existsSync(join(work,'group-1'))&&!existsSync(join(work,'blocks.rlp')));
    return port;
  });
  const result=await blocks(serve,src,async(rpc,stop,port)=>{
    assert.notEqual(previous,port);
    return captureBodies('resume','170',work,decode,(method,args)=>{
      if(method==='eth_getBlockByNumber')assert(args[1]===true&&Number(args[0])>8);
      else assert(method==='eth_chainId'&&!args.length);
      return rpc(method,args);
    });
  });
  const body=join(work,'blocks.rlp');
  assert(result.blocksReused===8&&!result.selectedNameRequested&&one(body,8<<20).equals(src));
  return body;
}

async function exercise(s,observer,inputs){
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-two-proofs-'));
  try{
    const h=(...xs)=>join(temp.path,...xs);
    const dir=(...xs)=>{const x=h(...xs);mkdirSync(x,{mode:0o700});return x};
    const big=s.end===170,n=String(s.end),kind=big?'trial-legacy-zero':'example-paths';
    const prefix=big?'legacy-linked-':'two-',mode=prefix+'practice',rev='c'.repeat(40);
    const name=big?'nightjar\n':'mist\n',sides=['a','b'];
    const w=dir('w'),round=rnd(),source=big?one(inputs.body,8<<20):null;
    const parent=s.parts.blocks.get(1)[0].parentHash.slice(2);
    const base=d=>[n,h(d,'parent'),h(d,'programs'),h(d,'round'),h(d,'ref'),h(d,'data','ordinary')];
    const seal=d=>h(d,'sealed','receipt'),params={a:[],b:[]};
    const holder=(op,d,...args)=>['holder',op,mode,rev,d,h(d,'station'),...base(d),seal(d),...params[d],...args];
    const pair=k=>sides.map(d=>h(d,'station',k+'.json'));
    const log=k=>[h('w',k+'.json'),h('w',k+'.pin')];
    const witness=(op,...args)=>['witness',op,mode,rev,w,n,h('w','round'),h('w','ref'),'1',...args];
    for(const d of ['w',...sides]){
      if(d!=='w'){dir(d);dir(d,'station')}
      put(h(d,'programs'),encode(s.roles));
      put(h(d,'round'),Buffer.from(round));put(h(d,'parent'),Buffer.from(parent));
    }
    stage='outside reference';
    put(h('w','blocks'),s.raw[0]);put(h('w','proofs'),s.raw[2]);
    const profile=big?'trial':'example';
    const observerResult=await outside(['reference',profile,round,h('w','programs'),'-','records',h('w','blocks'),h('w','proofs')]);
    const g=spawnSync(observer,['reference',profile,h('w','round'),h('w','programs'),
      h('w','blocks'),h('w','proofs'),h('w','other')],{timeout:60000});
    assert.equal(g.status,0,'Geth observer');
    assert.equal(pin(h('w','other')),observerResult.fingerprint);
    put(h('w','ref'),Buffer.from(observerResult.fingerprint));
    put(h('w','stop-id'),Buffer.from(rnd()));
    const record=async proofs=>{
      for(const d of sides){
        stage='retaining six files for '+d;
        put(h(d,'ref'),one(h('w',d==='a'?'ref':'other'),66));
        const plan={work:h(d,'data'),style:d==='a'?'block':'single',kind,roles:h(d,'programs')};
        const last=s.parts.blocks.get(s.end)[0].hash;
        const stop=q=>d==='a'?q.method==='eth_getProof'&&q.params[2]?.blockHash===last:
          q.method==='eth_getTransactionReceipt'&&q.params[0]===s.parts.blocks.get(big?20:10)[0].transactions[0];
        let old;
        await endpoint(s.parts,proofs,(port,stats)=>{old=port;return capture(plan,port,stats,stop)});
        const result=await endpoint(s.parts,proofs,(port,stats)=>{
          assert.notEqual(port,old);
          return capture(plan,port,stats);
        });
        assert.deepEqual(result.points,s.points);
        if(d==='a')assert(result.fetched[0]===0&&result.fetched[1]>0);
        if(big){
          stage='retaining original bodies for '+d;
          const body=await storeBodies(h(d,'bodies'),source,[inputs.serve,inputs.decode]);
          put(h(d,'build'),Buffer.from(bytes(readFileSync(inputs.inspect))));
          params[d]=[body,inputs.inspect,h(d,'build')];
        }
        stage='sealing two proofs at '+d;
        check(prefix+'seal',[...base(d),'-'],h(d,'sealed'),params[d]);
        privateStep(holder('arrive',d));
      }
      privateStep(witness('arrive',...pair('arrival')));
      for(const d of sides)privateStep(holder('restart',d));
      privateStep(witness('ready',...log('arrive'),...pair('check-in')));
    };
    if(big)await produce(inputs.proofs,temp.path,s,record);
    else await record(replies(s));
    // All local servers have exited. The fixed records are read-only inside
    // each room. No provider sees the name. No store reaches the witness.
    stage='isolated exchange';
    privateStep(witness('outage',...log('ready'),h('w','stop-id')));
    privateStep(witness('challenge',...log('outage')));
    privateStep(holder('hold','a',...log('challenge')),name);
    privateStep(holder('open','a',...log('challenge')),'',true);
    assert(!existsSync(h('a','station','opening.json')));
    const input=(d='b')=>[...base(d),seal(d)];
    const page=(d,key)=>{
      check(prefix+'page',input(d),h(d,key),params[d],name);
      return one(h(d,key,'private.html'),2<<20);
    };
    const incomplete=(k,nonce)=>{
      const file=h('b','data','ordinary',k),raw=one(file,8<<20);
      try{
        writeFileSync(file,raw.subarray(raw.indexOf(10)+1));
        check(prefix+'page',input(),h('b','missing-'+nonce),params.b,name,true);
      }finally{writeFileSync(file,raw)}
    };
    const a=page('a','first');
    stage='refusal after data loss';
    for(const [i,point] of s.points.entries())incomplete('slots-'+point+'.ndjson',i);
    incomplete('receipts.ndjson','rows');
    incomplete('blocks.ndjson','block');
    const bad=h('b','unrelated');
    put(bad,Buffer.from(rnd()));
    for(const i of [1,3,4,6])
      check(prefix+'page',input().with(i,bad),h('b','wrong-'+i),params.b,name,true);
    if(big){
      check('two-linked-seal',[...base('b'),'-'],h('b','foreign'),params.b,'',true);
      check('legacy-page',input(),h('b','unlinked'),[],name,true);
      check(prefix+'page',input(),h('b','other'),params.b.with(0,inputs.other),name,true);
      check(prefix+'page',input(),h('b','helper'),params.b.with(2,bad),name,true);
    }
    check(prefix+'page',input(),h('b','absent'),params.b,'notfound26\n',true);
    stage='repair and full replay';
    privateStep(holder('hold','b',...log('challenge')),name);
    privateStep(witness('freeze',...log('challenge'),...pair('sealed').reverse()),'',true);
    privateStep(witness('freeze',...log('challenge'),...pair('sealed')));
    for(const d of sides)privateStep(holder('open',d,...log('freeze')));
    const agreed=privateStep(witness('compare',...log('freeze'),...pair('opening')));
    assert.equal(agreed.privateCommitmentsMatched,2);
    const b=page('b','fixed');
    assert(a.equals(b));
    const all=json(h('a','station','complete','private.json'));
    const single=json(h('b','station','selected','private.json'));
    const {report:r}=all;
    assert.deepEqual(r.checkedStorageHeights,s.points);
    assert.equal(r.receiptCount,big?29:17);
    assert.equal(r.transactionAssociation,big);
    assert.equal(r.originalComparisonViews,big?166:8);
    const data=JSON.parse(Buffer.from(/<template id="view">([A-Za-z0-9+/=]+)<\/template>/.exec(a.toString())[1],'base64'));
    assert.deepEqual(data.checked,s.points);
    assert(data.linked===big&&data.name===single.account.tokenId&&data.owner===single.account.owner);
    assert(data.credit===single.account.Credit&&data.direct===single.account.Direct&&
      data.stake===single.account.Stake&&data.pending===single.account.Pending&&data.rewards===single.account.Rewards);
    const first=data.posts.find(p=>p.sequence===1);
    assert(first&&first.originalWriter!==first.currentHolder);
    const later=data.actions.filter(e=>e.post===first.id&&e.recipient);
    assert.equal(later.filter(e=>e.recipientAtAction!==first.originalWriter).length,big?2:0);
    assert(data.actions.some(e=>e.recipientAtAction&&e.recipientAtAction!==e.recipientNow));
    if(big)assert(data.actions.every(e=>e.network?.hash&&BigInt(e.network.networkChargeWei)>0n));
    else assert(data.actions.every(e=>e.network===null));
    return {sample:s.name,profile:kind,blocks:r.blocks,receipts:r.receiptCount,failed:r.reverted,
      names:r.names,posts:r.posts,originalAccountViews:r.originalComparisonViews,points:r.checkedStorageHeights,
      writerTransferred:true,originalHistoryReferencesMatched:true,originalBodiesMatched:big,
      gasPayers:big?r.networkPayers:null,signatures:big?r.signaturesChecked:0,
      networkPayerDifferentFromActor:big?all.events.filter(x=>x.actorHolder!==x.network.networkPayer).length:null,
      recipientDifferentFromOriginalWriter:later.filter(x=>x.recipientAtAction!==first.originalWriter).length,
      differentCurrentHolderForEarlierRecipient:true,
      recoveredSelectedBalancesMatched:true,earlyOpeningRefused:true,swappedAnswersRefused:true,
      missingBlockOrReceiptRefused:true,storageRemovalRefusedAtBothHeights:true,wrongPinsRefused:4,
      outsideImplementations:2,recordersInterrupted:2,receiptStyles:['block','single'],
      signedBodyRecordersInterrupted:big?2:0,originalSlotsReusedAfterInterruption:true,
      damagedThenRepairedPagesMatched:true,privateAnswersAgreed:2,outsideSelectionSent:false,
      localServersRunningAtRead:false,operators:1,guestReboot:false,independentCustody:false,
      outageWitnessed:false,originAuthenticated:false,transactionReplay:false,signingEnabled:false,release:false};
  }finally{temp.remove()}
}

export async function drill([which,observer,streams,frames,proofs,tools,first,second,...rest]){
  assert(process.platform==='linux'&&!rest.length&&observer&&
    Object.values(networkInterfaces()).flat().every(a=>a.internal),'local isolated trial');
  process.umask(0o077);
  if(which==='example'&&!streams)return [await exercise(rawData('example'),resolve(observer),{})];
  assert(which==='original'&&second);
  const output=[];
  for(const [i,id] of ['first','second'].entries()){
    const args={body:resolve([first,second][i]),other:resolve([second,first][i]),proofs:resolve(proofs)};
    for(const k of ['inspect','serve','decode'])args[k]=resolve(tools,k);
    output.push(await exercise(rawData(id,resolve(streams),resolve(frames)),resolve(observer),args));
  }
  return output;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  drill(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Recheck the local controls at '+stage+'.');process.exitCode=2;
  });
