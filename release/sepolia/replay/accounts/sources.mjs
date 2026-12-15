// Acquire both inputs before contacting a bootstrap, a relay or an archive.
// A live pin constrains the endpoint. A saved JSON reply cannot attest TLS.
import {request} from 'node:https';
import {X509Certificate} from 'node:crypto';
import {rootCertificates,checkServerIdentity} from 'node:tls';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {policy,authenticate} from '../receipts/checkpoint.mjs';
import {sha} from '../diverse/engines.mjs';

const check = (ok,reason) => { if(!ok) throw Error(reason); };
const time = () => Math.floor(Date.now()/1000);
const reader = fileURLToPath(new URL('../receipts/checkpoint.mjs',import.meta.url));
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const exact = (x,keys) => x && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).sort().join(' ')===keys.split(' ').sort().join(' ');
const write = (dir,key,x) => writeFileSync(join(dir,key),JSON.stringify(x)+'\n',{mode:0o600,flag:'wx',flush:true});
const hash = x => typeof x==='string' && /^[a-f0-9]{64}$/.test(x);
const latest = 'https://xrpc.cl/sepolia';
const previous = 'https://api.willow.tech/verify/checkpoint.json';
const schema = 'community.caw/sepolia/sources/1';

// This bounded profile has two exact public routes. Deliberately no discovery,
// credentials, redirects or caller-supplied URLs. Key rotation needs a new pin.
export function inspect(config){
  check(exact(config,'schema recent older authorities beacon execution archive') &&
    config.schema===schema && config.recent?.url===latest && config.older?.url===previous,'source configuration');
  const {recent,older,authorities,beacon,execution,archive}=config;
  check(Array.isArray(authorities) && authorities.length===3,'three header authorities');
  for(const src of [recent,older]) check(exact(src,'url spki') && hash(src.spki),'source key');
  for(const src of authorities) check(exact(src,'origin spki') && hash(src.spki),'header key');
  check(new Set([recent,older,...authorities].map(x=>x.spki)).size===5,'reused TLS key');
  const origins = [new URL(latest).origin,new URL(previous).origin,...authorities.map(x=>x.origin),beacon,execution,archive];
  for(const origin of origins) check(typeof origin==='string' && /^https:\/\/[a-z0-9.-]+$/.test(origin)
    && new URL(origin).origin===origin && !origin.endsWith('.'),'noncanonical origin');
  check(new Set(origins).size===8,'reused hostname');
  return {authorities,beacon,execution,archive};
}
function spki(certificate){
  return sha(certificate.publicKey.export({type:'spki',format:'der'}));
}
async function get(endpoint,method,params){
  const url=new URL(endpoint.url);
  const response=await new Promise((resolve,reject)=>{
    const req=request(url,{method:method?'POST':'GET',ca:rootCertificates,agent:false,
      minVersion:'TLSv1.2',rejectUnauthorized:true,signal:AbortSignal.timeout(15000),
      headers:{accept:'application/json','cache-control':'no-store',...(method?{'content-type':'application/json'}:{})},
      checkServerIdentity(host,certificate){
        return checkServerIdentity(host,certificate) || (host===url.hostname &&
          spki(new X509Certificate(certificate.raw))===endpoint.spki ? undefined : Error('source identity'));
      }},resolve);
    req.on('error',reject);
    req.end(method?JSON.stringify({method,params,jsonrpc:'2.0',id:1}):undefined);
  });
  try{
    check(response.socket.authorized && spki(response.socket.getPeerX509Certificate())===endpoint.spki,'source identity');
    check(response.statusCode===200 && !response.headers['content-encoding'],'source response');
    const chunks=[]; let size=0;
    for await(const chunk of response){
      check((size+=chunk.length)<=1048576,'source size'); chunks.push(chunk);
    }
    check(response.complete,'partial response');
    const obj=decode(Buffer.concat(chunks));
    if(!method)return obj;
    check(exact(obj,'jsonrpc id result') && obj.jsonrpc==='2.0' && obj.id===1 && obj.result,'source JSON-RPC');
    return obj.result;
  }finally{ response.destroy(); }
}
const checked=(header,now)=>verifySepoliaHeader(header,{now,maxFutureSeconds:0,maxAgeSeconds:3600});
const slotOf=header=>Number(header.slotNumber);

// The slot must have an execution block and an immediate child. The historical
// comparator is never a substitute for the fresh checkpoint.
export function derive(config,evidence){
  const rest=inspect(config);
  check(exact(evidence,'schema configSha256 at chain tip epoch child earlier') &&
    evidence.schema===schema && evidence.chain==='0xaa36a7' && hash(evidence.configSha256),'chain or schema');
  const {tip,child,epoch,earlier,at}=evidence;
  const head=checked(tip,at), next=checked(child,at), parent=checked(epoch,at);
  check([head,next,parent].every(x=>x.profile==='amsterdam-23'),'execution fork');
  check(next.parentHash===parent.hash && next.number===parent.number+1 &&
    slotOf(child)===slotOf(epoch)+1 && slotOf(epoch)===32*(Math.floor(slotOf(tip)/32)-1)
    && next.number<head.number && head.number-next.number<=slotOf(tip)-slotOf(child),'slot adjacency');
  check(exact(earlier,'slot root'),'prior checkpoint');
  const out={root:child.parentBeaconBlockRoot,slot:slotOf(epoch),source:new URL(latest).origin,
    prior:{root:earlier.root,slot:earlier.slot,source:new URL(previous).origin},...rest};
  policy(out,at);
  return out;
}

// At most 63 slots to inspect. A skipped slot *after* the target means the
// first height estimate is too low. Use binary search, never interpolate past
// the desired child and accept the wrong slot. No neighboring substitution.
export async function locate(tip,header){
  const target=32*(Math.floor(slotOf(tip)/32)-1)+1;
  let hi=Number(tip.number)-1, lo=hi+1-(slotOf(tip)-target);
  check(Number.isSafeInteger(hi) && Number.isSafeInteger(lo) && lo>0 && hi>=lo && hi-lo<=62,'range');
  for(let probe=0;probe<7 && lo<=hi;probe++){
    const n=probe===0?lo:lo+Math.floor((hi-lo)/2);
    const child=await header(n);
    check(Number(child.number)===n && Number.isSafeInteger(slotOf(child)),'wrong child height');
    if(slotOf(child)===target)return child;
    if(slotOf(child)<target)lo=n+1;
    else hi=n-1;
  }
  throw Error('missing child slot');
}

export async function sample(config,configSha256,read=get){
  inspect(config);
  const header=async number=>{
    const {transactions,withdrawals,uncles,size,totalDifficulty,...h}=
      await read(config.recent,'eth_getBlockByNumber',[number===null?'finalized':'0x'+number.toString(16),false]);
    const info=checked(h,time());
    check(number===null || info.number===number,'wrong height');
    return h;
  };
  const chain=await read(config.recent,'eth_chainId',[]);
  check(chain==='0xaa36a7','wrong chain');
  const tip=await header(null);
  const child=await locate(tip,header);
  const epoch=await header(Number(child.number)-1);
  const earlier=(await read(config.older)).sepolia;
  const evidence={schema,configSha256,at:time(),chain,tip,epoch,child,earlier};
  return {evidence,decision:derive(config,evidence)};
}

const input=(file,pin,limit=8192)=>{
  const bytes=snapshot(file,limit);
  check(hash(pin)&&sha(bytes)===pin,'separate digest');
  return decode(bytes);
};
export async function verifySource({configFile,configSha256,dir,sourceSha256,pin,periods}){
  const config=input(configFile,configSha256);
  const evidence=input(join(dir,'source.json'),sourceSha256,32768);
  check(evidence.configSha256===configSha256,'config pin');
  const expected=derive(config,evidence);
  const policyFile=join(dir,'policy.json'), saved=join(dir,'head');
  const policyBytes=snapshot(policyFile,8192);
  check(same(expected,decode(policyBytes)),'cross-source policy');
  const obs=input(join(saved,'checkpoint.json'),pin,1048576);
  check(obs.policySha256===sha(policyBytes) && obs.at>=evidence.at && obs.at-evidence.at<=120 &&
    obs.rows.every(row=>row.header.hash===evidence.tip.hash),'head disagreement or stale observation');
  const auth=await authenticate({policyFile,dir:saved,pin,periods});
  check(auth.report.beacon===expected.root && auth.report.checkpoint===expected.slot &&
    auth.report.priorRoot===expected.prior.root && auth.report.priorSlot===expected.prior.slot,'checkpoint binding');
  const bridge=snapshot(join(saved,'bridge','link.json'));
  check(sha(bridge)===obs.files['bridge/link.json'] &&
    decode(bridge).headers.at(-1).hash===evidence.child.hash,'missing authenticated child');
  return {...auth,source:{configSha256,sourceSha256,pin,slot:expected.slot,root:expected.root,
    finalized:evidence.tip.hash,earlier:expected.prior,offlineTlsProof:false,
    operatorIndependenceEstablished:false,trustlessBootstrap:false}};
}

async function collect(options){
  const {configFile,configSha256,dir,periods}=options;
  const config=input(configFile,configSha256);
  const {evidence,decision}=await sample(config,configSha256);
  mkdirSync(dir,{mode:0o700});
  write(dir,'source.json',evidence);
  write(dir,'policy.json',decision);
  const head=join(dir,'head');
  execFileSync(process.execPath,[reader,'--online',join(dir,'policy.json'),head,periods,
    '11771904','12315964','12332195','12333044'],{timeout:260000,stdio:['ignore','ignore','inherit']});
  return verifySource({...options,sourceSha256:sha(snapshot(join(dir,'source.json'))),
    pin:sha(snapshot(join(head,'checkpoint.json')))});
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try {
    const [mode,configFile,configSha256,dir,periods,sourceSha256,pin,...extra]=process.argv.slice(2);
    check(!extra.length && periods && (mode==='verify'?pin:mode==='--online' && sourceSha256===undefined),'usage');
    const args={configFile,configSha256,dir,periods,sourceSha256,pin};
    const auth=await (mode==='verify'? verifySource(args):collect(args));
    console.log(JSON.stringify({source:auth.source,checkpoint:auth.report,result:'PASS_WITHIN_SCOPE'},null,2));
  } catch(err) {
    console.error('INCOMPLETE. '+(err.code || String(err.message).split('\n')[0].slice(0,80)));
    process.exitCode=1;
  }
}
