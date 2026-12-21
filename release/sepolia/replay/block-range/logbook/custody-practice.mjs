// Public test only. Prepare a retained directory or exercise two formats on
// one machine. No private trial inputs, caller-selected endpoints or credentials.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {readFileSync,mkdirSync,mkdtempDisposableSync,mkdtempSync,realpathSync,
  renameSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {example} from './rehearsal.mjs';
import {unpack} from './recover.mjs';
import {retain} from './retain.mjs';

const file=k=>fileURLToPath(new URL(k,import.meta.url));
const prefix=()=>join(realpathSync(tmpdir()),'caw-invented-');
const write=(dir,k,v)=>writeFileSync(join(dir,k),v,{mode:0o600,flag:'wx'});
const challenge=()=>randomBytes(32).toString('hex'); // exercise value only
const sourceNames=['blocks.ndjson','receipts.ndjson','proofs.ndjson'];
const snapshots=['before.json','after.json'];
const fresh=(dir,k)=>{const x=join(dir,k);mkdirSync(x,{mode:0o700});return x};

async function held(dir){
  const [rows,pins]=example();
  assert.equal(pins.end,12);
  const data=unpack(rows,pins.end);
  // Match the ordinary read interface entirely in memory. Never open a connection.
  const read=async(method,args)=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber')return data.blocks.get(Number(args[0]))[0];
    if(method==='eth_getBlockReceipts')return data.batches.get(Number(args[0]))[0];
    if(method==='eth_getProof')return data.proofs.find(p=>p.address===args[0]);
    throw Error('outside public exercise');
  };
  const saved=await retain(join(dir,'partial'),pins,[read]);
  assert(saved.reopenedFromDisk&&!saved.independentCustody);
  write(dir,'roles',JSON.stringify(pins.roles));
  for(const k of snapshots)write(dir,k,readFileSync(file('example/'+k)));
  return pins;
}

async function practice(dir){
  const a=fresh(dir,'a'),b=fresh(dir,'b');
  const pins=await held(b);
  for(const k of [...sourceNames,...snapshots])write(a,k,readFileSync(file('example/'+k)));
  // Allow the source modules alone, never the original example data directory.
  const modules=[
    '../../../../../public/bounded-json.mjs','../../../../../reference/ethereum-state-proof.mjs',
    '../../../../../reference/keccak256.mjs','../../../observer/headers.mjs',
    '../../../observer/transport.mjs','../../fragments/store.mjs','../state/pieces.mjs',
    '../state/read.mjs','../state/state.mjs','../state/trie.mjs','acquire.mjs','activity.mjs',
    'custody-round.mjs','custody.mjs','fingerprint.mjs','individual.mjs','ledger.mjs',
    'private-files.mjs','receipts.mjs','recover.mjs','repair.mjs','retain.mjs','rewards.mjs',
    'storage.mjs','verify.mjs',
  ].map(k=>'--allow-fs-read='+file(k));
  const cli=file('custody-round.mjs');
  const guard="const p=process.permission; if(!p||p.has('fs.read',process.env.OTHER)||p.has('fs.read',process.env.EXAMPLE)||p.has('child')||p.has('fs.write')) process.exit(81)";
  const results=[];
  for(const mode of ['example','example-state']){
    let processes=0;
    const id=challenge();
    function run(side,op,fields=[],expected=0){
      const own=side==='a'?a:b;
      const source=side==='a'?['records',...sourceNames.map(k=>join(a,k))]:
        ['held',join(b,'roles'),join(b,'partial')];
      const extra=mode==='example'?['example']:snapshots.map(k=>join(own,k));
      const args=['--permission',...modules,'--allow-fs-read='+own,'--import',
        'data:text/javascript,'+encodeURIComponent(guard),cli,op,side,id,mode,pins.tip,pins.binding,
        ...extra,...fields,'--',...source];
      const r=spawnSync(process.execPath,args,{cwd:own,env:{OTHER:side==='a'?b:a,
        EXAMPLE:file('example/blocks.ndjson')},encoding:'utf8',input:'',timeout:30000,maxBuffer:262144});
      processes++;
      assert.equal(r.status,expected);
      if(expected===2){assert.equal(r.stdout,'');assert.match(r.stderr,/^INCOMPLETE/);return}
      assert.equal(r.stderr,'');
      const x=JSON.parse(r.stdout);
      assert(!x.independentCustody&&!x.originalOutageReproduced&&!x.signingAuthorityRecovered);
      return x;
    }
    const offers=[run('a','offer').offer,run('b','offer').offer];
    assert.notEqual(offers[0],offers[1]);
    const seal=run('a','confirm',offers).seal;
    assert.equal(run('b','confirm',offers).seal,seal);
    const frozen=[...offers,seal];
    for(const side of ['a','b'])assert(run(side,'ready',frozen).retainedSealMatches);
    run('b','ready',[...offers,challenge()],2);
    const request=[...frozen,challenge()];
    const left=run('a','answer',request).response,right=run('b','answer',request).response;
    assert.notEqual(left,right);
    run('b','restore',[...request,right],2);
    run('a','check',[...frozen,challenge(),right],2);
    // Only move a file we just created within this private temporary workspace.
    const src=join(b,'partial','receipts-12.json'),saved=join(dir,'aside');
    assert(realpathSync(src)===src);
    renameSync(src,saved);
    try{run('b','restore',[...request,left],2)}finally{renameSync(saved,src)}
    assert(run('a','check',[...request,right]).otherResponseMatches);
    assert(run('b','check',[...request,left]).otherResponseMatches);
    const x=run('a','restore',[...request,right]),y=run('b','restore',[...request,left]);
    assert.deepEqual(x.recovered,y.recovered);
    const changes=x.recovered.changes,last=changes.at(-1),prior=changes.at(-2);
    assert(last.height===12&&last.owner!==prior.owner);
    assert(x.recovered.history.posts[0].Writer===prior.owner);
    if(mode==='example-state')assert.deepEqual(y.checkedStorageHeights,[11,12]);
    assert.equal(processes,16);
    results.push({scope:x.scope,processes,views:x.views,names:x.names,posts:x.posts,
      storageHeights:y.checkedStorageHeights??[],wrongSealRefused:true,reflectedAnswerRefused:true,
      reusedResponseRefused:true,missingReceiptRefused:true,reopenedAfterRepair:true,
      privateResultsIdentical:true,earlierWriterPreserved:true});
  }
  return {scope:'INVENTED_MIXED_FORMAT_CONTROL',operatorCount:1,sourceCount:1,
    formats:['NDJSON','RETAINED_DIRECTORY'],peerAndOriginalReadDenied:true,results,
    originalTrialReplayed:false,independentCustody:false,publicFinality:false,signingEnabled:false};
}

try{
  assert.equal(process.argv.length,3);
  assert.equal(process.platform,'linux');
  if(process.argv[2]==='--prepare-held'){
    const dir=mkdtempSync(prefix());
    await held(dir);
    console.log(dir);
  }else{
    assert.equal(process.argv[2],'--check');
    const work=mkdtempDisposableSync(prefix());
    try{console.log(JSON.stringify(await practice(work.path),null,2))}finally{work.remove()}
  }
}catch{
  console.error('INCOMPLETE. Use the public example on Linux with Node 24.');
  process.exitCode=2;
}
