// Holder-side intake. Explicit loopback only. No name, signer, provider
// token, network default, transaction or archive-supplied destination.
import {createHash,randomUUID} from 'node:crypto';
import {realpathSync,lstatSync,mkdirSync,openSync,writeFileSync,closeSync,fsyncSync,
  constants,linkSync,unlinkSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {read} from '../../../observer/transport.mjs';
import {need} from '../state/trie.mjs';
import {input,privateResult} from '../state/state.mjs';
import {file} from './private-files.mjs';
import {reader,collect} from './acquire.mjs';
import {retained,retain} from './retain.mjs';
import {allTrialViews} from './recover.mjs';
import {buildWithPaths} from './custody.mjs';
import {main as reference} from './custody-reference.mjs';
import {collectPaths,verifyPaths} from './custody-paths.mjs';

const encode=x=>Buffer.from(JSON.stringify(x)+'\n');
const digest=x=>createHash('sha256').update(x).digest('hex');
const present=p=>!!lstatSync(p,{throwIfNoEntry:false});
export const rolesFrom=path=>{
  const bytes=input(path);need(bytes.length<=2048,'role size');
  return parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(bytes),2048);
};
export function directory(p){
  const x=lstatSync(p);
  need(x.isDirectory()&&realpathSync(p)===p&&x.uid===process.getuid()&&
    !(x.mode&0o077),'owned private directory');
}
function sync(p){
  const fd=openSync(p,constants.O_NOFOLLOW|constants.O_DIRECTORY|constants.O_RDONLY);
  try{fsyncSync(fd)}finally{closeSync(fd)}
}
export function save(p,bytes){
  if(present(p)){need(file(p).equals(bytes),'different stored data');return}
  const folder=dirname(p),part=join(folder,'.writing-'+randomUUID());
  const fd=openSync(part,'wx',0o600);
  try{
    try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
    linkSync(part,p);
  }finally{unlinkSync(part)}
  sync(folder);
}
async function request(url,req){
  // This is an internally generated query, never deserialized from a file.
  need(req?.method==='eth_getProof'&&req.params[1].length<=16&&
    req.params[2].requireCanonical===true,'proof queries only');
  const reply=await read(url,req);
  need(reply?.jsonrpc==='2.0'&&reply.id===req.id&&Object.keys(reply).length===3&&
    reply.result&&typeof reply.result==='object','proof response');
  return reply.result;
}
const streams=['blocks.ndjson','receipts.ndjson','proofs.ndjson'];

async function intake(args,disk){
  const [action,kind,mode,round,witness,roleFile,root,port]=args;
  const offline=action==='reopen';
  const ingest=disk!==undefined;
  need(process.platform==='linux'&&(offline?!ingest&&args.length===7:
    ingest?args.length===7&&['start','resume'].includes(action):
    ['start','resume'].includes(action)&&args.length===8&&/^[1-9][0-9]{3,4}$/.test(port)&&
      Number(port)>=1024&&Number(port)<=65535),'private Linux host or source');
  need(['trial-paths','example-paths','trial-legacy-zero'].includes(kind)&&
    ['records','held'].includes(mode),'explicit evidence');
  need(root&&resolve(root)===root&&root.length<=1800&&!/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(root),'canonical path');
  if(!offline)directory(dirname(root));
  const fresh=action==='start';
  if(fresh)need(!present(root),'fresh private destination');else directory(root);
  const example=kind==='example-paths';
  const points=example?[11,12]:[97,170],policy=kind==='trial-legacy-zero'?'legacy-zero':'paths';
  const roles=rolesFrom(roleFile),held=mode==='held';
  const sub=join(root,'partial'),paths=streams.map(n=>join(root,n));
  const marker=join(root,'.receipt-scope');
  const match=async(source)=>reference(['match',example?'example':'trial',round,roleFile,witness,...source]);
  const checkDisk=()=>match(held?['held',sub]:['records',paths[0],paths[2]]);
  // Confirm the separately obtained reference at the beginning, before
  // collecting receipts or storage. A different role order cannot match it.
  const checkSource=()=>match(ingest?['records',...disk.reference]:['--local',port]);
  const {tip,binding,end}=await (offline?checkDisk():checkSource());
  const options={tip,binding,end,roles};
  const tag=encode(digest(encode(['caw/holder-source/1',kind,mode,round,witness,tip,binding,roles])));
  if(fresh){
    mkdirSync(root,{mode:0o700});sync(dirname(root));
    save(marker,tag);
  }
  need(file(marker).equals(tag),'other enrollment');
  const manifest=join(root,'.complete'),programs=join(root,'roles');
  if(offline)need(present(manifest),'incomplete collection');
  else{
    need(!present(manifest),'use reopen on a completed archive');
    save(programs,encode(roles));
  }
  need(file(programs).equals(encode(roles)),'other program order');
  const url=offline||ingest?null:'http://127.0.0.1:'+port;
  let newlyFetched=0;
  if(!offline){
    const source=ingest?disk.reader:reader(url);
    if(held)await retain(sub,options,[source]);
    else{
      const {files}=await collect([source],options);
      for(const [i,p] of paths.entries())save(p,files[i]);
    }
  }
  const files=held?(await collect([retained(sub,options)],options)).files:paths.map(p=>file(p));
  const history=allTrialViews(files,options);
  const proofs=[],slots=[];
  for(const n of points){
    const path=join(root,'paths-'+n+'.json');
    if(ingest)save(path,disk.packets.get(n));
    else if(!offline&&!present(path)){
      const {packet}=await collectPaths(history,n,policy,async req=>{
        newlyFetched++;return request(url,req);
      });
      save(path,packet);
    }
    const packet=file(path);
    const check=verifyPaths(history,n,policy,packet);
    proofs.push(packet);
    slots.push({point:n,slots:check.checkedSlots,posts:check.posts,names:check.names,
      legacyZeroRecords:check.trialZeroRecords});
  }
  if(!offline){
    const last=await checkSource();
    need(tip===last.tip&&binding===last.binding,'changed source');
  }
  const recheck=await checkDisk();
  need(tip===recheck.tip&&binding===recheck.binding&&file(marker).equals(tag),'changed disk');
  const local=buildWithPaths(files,options,proofs,policy);
  const x=local.receipt;
  const seal=encode(digest(encode(['caw/holder-complete/1',digest(tag),x.commitment,
    files.map(digest),proofs.map(digest)])));
  if(!offline)save(manifest,seal);
  need(file(manifest).equals(seal)&&file(programs).equals(encode(roles)),'different retained data');
  const report={scope:x.scope,mode,blocks:end,views:x.views,receipts:x.receipts,failed:x.failed,
    names:x.names,posts:x.posts,proofs:slots,additionalStorageRequests:newlyFetched,
    separateFingerprintMatched:true,recheckedFromDisk:true,offline,selectedNameSent:false,
    fullStorageTablesRequired:false,priorBuilderSummaryUsed:false,programSemanticsProved:false,
    externalIdentityProved:false,independentCustody:false,originalOutageReproduced:false,
    publicFinality:false,signingEnabled:false};
  // Only local callers can ask for a private result. Keep the digest off
  // ordinary reports. It belongs apart from this store and its metadata.
  const backupPin=digest(encode(['caw/standalone-reader/1',kind,mode,round,witness,digest(seal)]));
  return {report,tip,binding,backupPin,standalone:local.standalone,inputs:points.map(n=>join(root,'paths-'+n+'.json')),
    source:held?['held',programs,sub]:['records',...paths]};
}

export async function main(args){
  return (await intake(args)).report;
}

// This entry point accepts a pre-checked in-memory archive reader and
// proof packets. The CLI above never loads code or routes from that archive.
// Re-read everything from the new store without the importer before returning.
export async function fromDisk(args,disk){
  need(disk&&Array.isArray(disk.reference)&&disk.reference.length===2&&
    typeof disk.reader==='function'&&disk.packets instanceof Map,'disk source');
  await intake(args,disk);
  const [,kind,mode,round,witness,,root]=args;
  const local=await heldInputs(kind,mode,round,witness,root);
  return {...local.report,source:'REPLAYED_RESPONSES',sourceAuthenticationProved:false};
}

// Only re-open local data. The expected reference still comes from outside.
export async function heldInputs(kind,mode,round,witness,root){
  return intake(['reopen',kind,mode,round,witness,join(root,'roles'),root]);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check outside fingerprint, program order, storage profile, private files and local archive.');
    process.exitCode=2;
  });
}
