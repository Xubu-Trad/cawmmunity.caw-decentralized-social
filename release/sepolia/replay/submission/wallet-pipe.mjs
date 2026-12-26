// Local pipe for fourteen previously published, synthetic Issue 6 posts.
// The process cannot choose an endpoint, payer, signature or transaction.
// Never connect stdin/stdout to a wallet, RPC service or public network.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readSync,writeSync} from 'node:fs';
import {isatty} from 'node:tty';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {keccak256Hex} from '../../../../reference/keccak256.mjs';

const expected='8204f7a94d4202803de5c0ae62161cfe7a5c707c0bd23f303fe4d1d0ec7f3d8b';
export function index(raw){
  assert(Buffer.isBuffer(raw)&&raw.length===2759&&
    createHash('sha256').update(raw).digest('hex')===expected,'changed review list');
  const entries=JSON.parse(raw.toString('utf8'));
  assert(entries.length===14&&new Set(entries.map(x=>x.review)).size===14&&
    new Set(entries.map(x=>x.tx)).size===14);
  return entries;
}
export function request(raw,review,at){
  const saved=index(raw).find(q=>q.review===review);
  assert(saved&&Number.isSafeInteger(at)&&saved.at<=at&&at<saved.end,'review or time');
  return saved;
}
export function carry(raw,mode,review,at,load){
  const saved=request(raw,review,at);
  assert(['refuse','silent','empty','lost','pass'].includes(mode),'fixed refusal modes only');
  if(mode==='refuse')return {code:20};
  const b=load();
  assert(Buffer.isBuffer(b)&&b.length>1&&b.length<65536&&b[0]===2&&
    keccak256Hex('0x'+b.toString('hex'))===saved.tx,'different transaction');
  switch(mode){
    case 'silent':return {code:21};
    case 'empty':return {code:0,reply:saved.tx};
    case 'lost':return {code:22,delivery:b};
    case 'pass':return {code:0,delivery:b,reply:saved.tx};
  }
}
function pipe(){
  const b=Buffer.alloc(65536);
  let n=0;
  while(n<b.length){
    const k=readSync(0,b,n,b.length-n,null);
    if(!k)break;
    n+=k;
  }
  return b.subarray(0,n);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,review,when]=process.argv.slice(2);
    assert(process.argv.length===5&&/^[1-9][0-9]{9}$/.test(when)&&
      process.platform==='linux'&&!isatty(0)&&!isatty(1)&&!isatty(2)&&
      Object.values(networkInterfaces()).flat().every(n=>n.internal));
    const raw=readFileSync(new URL('./wallet-pipes.json',import.meta.url));
    const {delivery,reply,code}=carry(raw,mode,review,Number(when),pipe);
    if(delivery)assert.equal(writeSync(1,delivery),delivery.length);
    if(reply)assert.equal(writeSync(2,reply),66);
    process.exitCode=code;
  }catch{process.exitCode=2}
}
