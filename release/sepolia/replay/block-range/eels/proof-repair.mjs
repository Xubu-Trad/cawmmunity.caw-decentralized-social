// Recover selected proof paths in a local trial. No network, deployment,
// signature operation, exposed full table, or reliance on an archive's labels.
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {closeSync,constants,fsyncSync,linkSync,lstatSync,openSync,readdirSync,
  realpathSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {openFragments} from '../../fragments/store.mjs';
import {answer} from '../state/project.mjs';
import {chain,data,need,tuple} from '../state/trie.mjs';
import {verifiedPaths} from '../state/account.mjs';
import {file} from '../logbook/private-files.mjs';
import {worker} from './isolated-read.mjs';

const lock=fileURLToPath(new URL('../../../funded-build.json',import.meta.url));
const pack=rows=>Buffer.from(rows.map(r=>JSON.stringify(r)+'\n').join(''));
const MiB=1024*1024;

export function requested(raw){
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=65536,'request budget');
  const lines=new TextDecoder('utf8',{fatal:true}).decode(raw).replace(/\r?\n$/,'').split(/\r?\n/);
  need(lines.length>0&&lines.length<=16,'request count');
  const ids=new Set(),keys=new Set();
  return lines.map(line=>{
    const q=parseBoundedJson(line,4096);
    need(q?.jsonrpc==='2.0'&&q.method==='eth_getProof'&&Object.keys(q).length===4&&
      Number.isSafeInteger(q.id)&&q.id>=0&&!ids.has(q.id)&&tuple(q.params,3),'query');
    ids.add(q.id);
    const [address,slots,at]=q.params;
    data(address,20);
    need(Array.isArray(slots)&&slots.length>0&&slots.length<=16,'request size');
    need(at?.requireCanonical===true&&Object.keys(at).length===2,'block selector');
    data(at.blockHash,32);
    for(const key of slots){
      data(key,32);
      need(!keys.has(address+key),'repeated selection');
      keys.add(address+key);
    }
    return q;
  });
}

// A complete private frame travels in process memory. Only the selected
// proof rows can leave this reader. Never send a table to the public site.
export function select(frame,pins,queryBytes,{trial=false}={}){
  const queries=requested(queryBytes);
  const {point,end,tip}=pins;
  need(Buffer.isBuffer(frame)&&frame.length>0&&frame.length<=8*MiB,'pipe budget');
  const packet=JSON.parse(frame);
  need(tuple(packet,5)&&tuple(packet[4],0),'exclude publications');
  const [,headers,nodes]=packet;
  const {roles,raw,total,retainedZero}=answer(frame,pins,queries);
  need(!retainedZero||trial===true,'local trial path requires explicit opt-in');
  need(raw.length>0&&raw.length<=8*MiB,'proof budget');

  // Reopen with the receiving verifier, using account-only proofs for
  // unselected roles. This catches path inconsistencies before publication.
  const root=chain(headers,point,end,tip);
  const tree=openFragments([{nodes,code:[]}]);
  const anchors=roles.map(([address])=>tree.proofOnly(root,address).proof);
  const pieces=[];
  for(let i=0;i<headers.length;i+=256)pieces.push(pack(headers.slice(i,i+256).map(h=>['header',h])));
  const checked=verifiedPaths(pieces,roles,[pack(anchors),raw],pins,trial);
  const expected=roles.map(()=>[]);
  for(const {params:[address,keys]} of queries){
    const index=roles.findIndex(([a])=>a===address);
    for(const key of keys)expected[index].push(data(key,32));
  }
  need(checked.count===total&&checked.zeros===retainedZero&&
    total===expected.flat().length&&checked.missing(expected).every(row=>!row.length),'selection coverage');
  return {raw,total,retainedZero};
}

function owned(path,directory){
  const s=lstatSync(path);
  need(realpathSync(path)===path&&s.uid===process.getuid()&&!(s.mode&0o077)&&
    (directory?s.isDirectory():s.isFile()&&s.nlink===1),'private local input');
}

function writeOnce(folder,dest,raw){
  const staging=join(folder,'.part-'+randomUUID());
  const fd=openSync(staging,'wx',0o600);
  try{
    try{writeFileSync(fd,raw);fsyncSync(fd)}finally{closeSync(fd)}
    linkSync(staging,dest);
  }finally{unlinkSync(staging)}
  const parent=openSync(folder,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
  try{fsyncSync(parent)}finally{closeSync(parent)}
}

class Unfinished extends Error {}

export function workerValue(result,mode){
  if(exitKind(result)===3)throw new Unfinished();
  need(result.status===0,'replay refused');
  if(result.stderr?.length||!result.stdout?.length)throw new Unfinished();
  let value;
  try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(result.stdout))}
  catch{throw new Unfinished()}
  const valid=mode==='--plan'?Array.isArray(value)&&value.every(x=>
    x&&typeof x==='object'&&Object.keys(x).length===2&&Number.isSafeInteger(x.block)&&
    x.block>0&&x.block<=4096&&typeof x.hash==='string'&&/^0x[0-9a-f]{64}$/.test(x.hash)):
    mode==='--rebuild'?tuple(value,4)&&value[0]==='caw/local-rebuild/1':
    mode==='--project'&&tuple(value,5)&&value[0]==='caw/local-storage/1';
  if(!valid)throw new Unfinished();
  return value;
}

// Exit 2 means an explicit refusal. No timeout, signal or broken tool may
// be accepted as a negative test of a specific evidence condition.
export function exitKind(result){
  if(result.error||result.signal)return 3;
  if(result.status===0)return 0;
  return result.status===2&&!result.stdout?.length&&/^INCOMPLETE\./.test(result.stderr)?2:3;
}

function prepare(args,rebuild){
  const isolated=args[0]==='--isolated';
  const [mode,dir,p,n,tip,binding,...extra]=args.slice(isolated?1:0);
  const plan=mode==='--plan',trial=mode==='--trial-answer';
  need(!extra.length&&(rebuild?mode==='--rebuild':plan||trial||mode==='--answer')&&[p,n].every(a=>/^[1-9][0-9]{0,3}$/.test(a))&&
    /^0x[0-9a-f]{64}$/.test(tip)&&/^[0-9a-f]{64}$/.test(binding),'arguments');
  const point=Number(p),end=Number(n);
  need(point>=5&&point<=end&&end<=4096,'range');
  const job=resolve(dir),incoming=join(job,'incoming');
  owned(job,true);owned(incoming,true);
  const parts=[];
  for(const name of readdirSync(incoming)){
    owned(join(incoming,name),false);
    if(name==='headers.ndjson'||name==='accounts.ndjson')continue;
    need(/^part-[0-9]{1,4}\.ndjson$/.test(name)&&parts.length<64,'unexpected archive input');
    parts.push(name);
  }
  const path=join(job,'queries.ndjson'),dest=join(job,'answer.ndjson');
  let query;
  if(rebuild){
    need(readdirSync(job).every(n=>n==='incoming'),'read-only job');
  }else if(!plan){
    owned(path,false);
    need(!lstatSync(dest,{throwIfNoEntry:false}),'choose a fresh destination');
    query=file(path);
    requested(query);
  }
  let exe,prefix;
  try{[exe,prefix]=worker(incoming,isolated,'replay_slots.py')}
  catch{throw new Unfinished()}
  const op=plan?'--plan':rebuild?'--rebuild':'--project';
  const result=spawnSync(exe,[...prefix,op,lock,p,n,tip,binding,...parts.sort()],
    {cwd:incoming,env:{},timeout:180000,maxBuffer:8*MiB});
  const value=workerValue(result,op);
  return {isolated,plan,trial,job,dest,query,result,missing:plan?value:null,pins:{point,end,tip,binding}};
}

// Only the offline reader calls this internal mode. Its private frame
// must be consumed locally rather than relayed as an account statement.
export function replayPrefix(args){
  const {isolated,result,pins}=prepare(args,true);
  return {isolated,bytes:result.stdout,pins};
}

export function run(args){
  const {isolated,plan,trial,job,dest,query,result,pins,missing}=prepare(args,false);
  const {point,end,tip,binding}=pins;
  if(plan)return {scope:'LOCAL_TRIAL_MISSING_BODIES_ONLY',executionChecked:false,
    missing};
  const {raw,total,retainedZero}=select(result.stdout,{point,end,tip,binding},query,{trial});
  writeOnce(job,dest,raw);
  return {scope:'LOCAL_TRIAL_PROOF_REPAIR',isolated,point,end,format:trial?'TRIAL_PATHS':'ETH_GET_PROOF',
    selected:total,retainedZero,headersChecked:end,executedThrough:point,
    tipAuthenticationEstablished:false,independentCustody:false,publicFinality:false,
    fullWorldState:false,signingEnabled:false,writeEnabled:false};
}

export function stopped(e){
  const interrupted=e instanceof Unfinished||e instanceof RangeError||
    (typeof e?.code==='string'&&/^(?:E[A-Z]+|ERR_CHILD_PROCESS)/.test(e.code));
  console.error(interrupted?'INCOMPLETE. Replay interrupted or runtime unavailable. No refusal established.':
    'INCOMPLETE. Check the private job, program and history pins, requests and a fresh destination.');
  process.exitCode=interrupted?3:2;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(run(process.argv.slice(2))))}
  catch(e){stopped(e)}
}
