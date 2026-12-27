// Optional, unsigned preparation by two separate people before collection.
// This CLI cannot sign, start a server, create a witness card, choose an
// account, approve a cutoff, or decide whether two machines are independent.
import {lstatSync,mkdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {need} from '../../release/sepolia/replay/block-range/state/trie.mjs';
import {isolated,separate} from '../../release/sepolia/replay/block-range/logbook/transfer-station.mjs';
import {saved} from '../../release/sepolia/replay/block-range/logbook/watch.mjs';
import {one,pin,put,privateDir,names,encode,digest} from '../../release/sepolia/replay/block-range/logbook/range-reader.mjs';
import {storedFiles} from '../../release/sepolia/replay/block-range/logbook/stored-source.mjs';
import {contribute,candidates,firstHeight,inputs} from './local-choices.mjs';
import {prepareSource,witnessPoint} from './local-points.mjs';

const line=x=>Buffer.from(x+'\n');
const payload=x=>Buffer.isBuffer(x)?x:line(x);
function write(dir,key,value){
  const raw=payload(value);
  const path=join(dir,key);
  put(path,raw);
  need(one(path,raw.length).equals(raw),'changed write');
}
function fresh(dir){
  privateDir(dirname(dir));
  mkdirSync(dir,{mode:0o700});
  privateDir(dir);
  return dir;
}

export function agreement(run){
  const {parent,roles,tip,end}=run.opts;
  return end===firstHeight?run.earlier:
    digest(['caw/local-two-stops/end/1',run.earlier,parent,roles,end,tip]);
}

function priorMatches(dir,run,mark){
  privateDir(dir);
  const {opts,earlier}=run;
  need(earlier===mark&&pin(join(dir,'agreement'))===mark&&
    pin(join(dir,'parent'))===opts.parent&&pin(join(dir,'tip'))===opts.earlier.slice(2)&&
    one(join(dir,'roles'),2048).equals(encode(opts.roles)),'prior stop changed');
}

async function writeArchive(dir,run,files,phase){
  const base=fresh(join(dir,'ordinary')),proofs=fresh(join(dir,'earlier'));
  for(const [index,name] of names.entries())write(base,name,files.ordinary[index]);
  for(const [height,body] of files.extra)write(proofs,'slots-'+height+'.ndjson',body);
  const view=await storedFiles(run.opts,base,proofs,phase);
  need(view.summary.unsignedRehearsal&&view.summary.requests===files.summary.requests,'reread');
}

function writePoint(dir,point){
  const watch=fresh(join(dir,'watch'));
  write(dir,'round',point.round);
  write(watch,'headers.ndjson',point.headers);
  write(watch,'programs.ndjson',point.programs);
  write(watch,'watch.pin',point.seal);
  // No Geth reference file here. The observer obtains that separately.
}

export function command(args){
  const [op,role,...items]=args;
  need(['source','observer'].includes(role),'role');
  if(op==='draw'){
    need((items.length===2||items.length===3)&&['like','recaw'].includes(items[0]),'draw inputs');
    const [choice,target,prior]=items;
    separate(items.slice(1));
    return {op,role,choice,target,prior};
  }
  const initial=op==='first';
  need(initial?items.length===4:op==='last'&&items.length===(role==='observer'?10:8),'command');
  separate(items);
  const [build,a,b,target,previous,agreed,x,y,reference,seal]=items;
  return {op,role,build,a,b,target,previous,agreed,x,y,reference,seal};
}

async function run(args,phase){
  process.umask(0o077);
  need(process.platform==='linux'&&typeof process.getuid==='function'&&
    process.getuid()===process.geteuid(),'local Linux account');
  isolated();
  const c=command(args);
  const {op,role,target}=c;
  for(const file of [target,c.prior,c.build,c.a,c.b,c.previous,c.agreed,c.x,c.y,c.reference,c.seal]){
    if(file!==undefined)privateDir(dirname(file));
  }
  need(!lstatSync(target,{throwIfNoEntry:false}),'new destination required');
  if(op==='draw'){
    const row=contribute(role,c.choice,c.prior?pin(c.prior):null);
    put(target,row);
    need(one(target,256).equals(row),'contribution readback');
    return {op,role};
  }
  phase('CHOICES_AND_BUILD');
  const build=one(c.build,256<<10),a=one(c.a,256),b=one(c.b,256);
  const end=op==='last',observer=role==='observer';
  const extension=end?[pin(c.agreed),one(c.x,256),one(c.y,256)]:null;
  const plan=inputs(a,b,extension);
  phase('LOCAL_EXECUTION');
  const {executeTrial}=await import('./local-history.mjs');
  const run=await executeTrial(build,a,b,extension);
  let prior=null;
  if(end){
    phase('PREVIOUS_OBSERVATION');
    priorMatches(c.previous,run,extension[0]);
    if(observer)prior=saved(join(c.previous,'parent'),join(c.previous,'roles'),
      [String(firstHeight),join(c.previous,'tip'),join(c.previous,'round'),
        join(c.previous,'watch'),c.reference,c.seal]);
  }
  phase(observer?'OBSERVER_PROGRAM_PROOFS':'SOURCE_PREPARATION');
  const observation=observer?await witnessPoint(run,prior):null;
  const files=end&&!observer?await prepareSource(run):null;
  phase('WRITE_NEW_FILES');
  fresh(target);
  write(target,'parent',run.opts.parent);
  write(target,'roles',encode(run.opts.roles));
  write(target,'tip',run.opts.tip.slice(2));
  if(observer){
    writePoint(target,observation);
    if(end)write(target,'fictional-labels',encode(candidates(plan.id)));
  }
  if(files)await writeArchive(target,run,files,phase);
  // Completion marker last. Check it through an independent channel.
  write(target,'agreement',agreement(run));
  return {op,role,blocks:run.opts.end,archivePrepared:!!files,observerChecksStillRequired:true};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  let phase='ISOLATION_AND_ARGUMENTS';
  run(process.argv.slice(2),p=>{phase=p}).then(info=>{
    console.log(JSON.stringify({scope:'UNSIGNED_LOCAL_PREPARATION',...info,independentCustody:false,
      authenticatedOrigin:false,signedHistory:false,builderOutageProved:false,release:false}));
  }).catch(()=>{
    console.error('INCOMPLETE. Stopped at '+phase+'. Keep any partial folder separate.');
    process.exitCode=2;
  });
}
