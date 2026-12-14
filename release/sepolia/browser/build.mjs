// Package the existing proof implementations. Drop SQLite, CLI and transaction
// entry points. Fail if a source boundary shifts instead of guessing offsets.
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url));
const manifest=readFileSync(new URL('../funded-build.json',import.meta.url));
const digest=createHash('sha256').update(manifest).digest('hex');
if(digest!=='5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38') throw Error('Review compiler pins');
function adapt(source,...changes){
  for(const [from,to,replacement=''] of changes){
    const start=source.indexOf(from),end=to ? source.indexOf(to,start+from.length) : source.length;
    if(start<0||end<0) throw Error('Missing boundary '+from);
    source=source.slice(0,start)+replacement+source.slice(end);
  }
  return source;
}
const adapters={
  'account-change.mjs':s=>adapt(s,['import {createRequire}',"import {inspectFundsAt}"],
    ['const {Interface','const events',"import {Interface,getAddress,id,parseEther,ZeroAddress,keccak256,concat} from 'ethers';\n"]),
  'finality.mjs':s=>adapt(s,
    ['import {createHash}',"import {verifySepoliaHeader}",`import {sha256} from '@noble/hashes/sha256';
    import {bls12_381 as bls} from '@noble/curves/bls12-381';\n`],
    ['const require =','const genesis'],
    ['const hash =','const hex =','const hash=(a,b)=>Buffer.from(sha256(Buffer.concat([a,b])));\n'],
    ['out.writeBigUInt64LE','return out;', 'new DataView(out.buffer,out.byteOffset,32).setBigUint64(0,BigInt(number(v)),true);\n  ']),
  'state.mjs':s=>adapt(s,['import {openStore}','export const word'],['export function currentTip','// Anvil']),
  'verified-funds.mjs':s=>adapt(s,['import {currentTip,','proveSlots,','import {'],['import {rpc as publicRead','const mapping'],['export async function readVerifiedFunds']),
  'funded-actions.mjs':s=>adapt(s,['const {Interface','const operations',"import {Interface,getAddress,formatEther,id} from 'ethers';\n"],['export async function prepareAction']),
  'deployment.mjs':s=>adapt(s,['// No endpoint','function requireMatch',`import {getBytes,keccak256} from 'ethers';
    import {sha256} from '@noble/hashes/sha256';
    const sha=x=>Buffer.from(sha256(x)).toString('hex');
    const pins=${manifest};\n`],
    ['requireMatch(sha(manifest)','const roles'],
    ['const coder','// Solc'],
    ['const height','export function checkRuntime'],['function receiptRecord'])
};
// Compile the portal against its own exact runtime pins. This adapter is
// unavailable to the hosted reader and to the public transaction bundle.
function disposable(s) {
  return adapt(adapters['verified-funds.mjs'](s),
    ["import {checkRuntime}",'const mapping',`function checkRuntime(role,code,c) {
      if(keccak256(code)!==c.runtimeKeccak256)throw Error('Local code mismatch '+role);
    }\n`],
    ['record.chainId===11155111',' && typeof name','record.chainId===1337']);
}
const options={
  absWorkingDir:dir,entryPoints:['worker.mjs'],platform:'browser',format:'iife',bundle:true,
  minify:true,write:false,legalComments:'inline',target:'es2022',
  alias:{'node:buffer':'buffer'},inject:['./bytes.mjs'],nodePaths:[dir+'node_modules'],
  plugins:[{name:'read-only',setup(ctx){
    // The console and reader each lock ethers. Resolve only one copy, even
    // when both projects are installed next to a review checkout.
    ctx.onResolve({filter:/^ethers$/},args=>{
      if(!args.pluginData?.reader)return ctx.resolve(args.path,{
        kind:args.kind,resolveDir:dir,pluginData:{reader:true}});
    });
    ctx.onLoad({filter:/\.mjs$/},({path})=>{
      const file=path.split(/[\\/]/).pop();
      const transform=ctx.initialOptions.define?.__CAW_DISPOSABLE__==='true' && file==='verified-funds.mjs'
        ? disposable : adapters[file];
      if(transform) return {contents:transform(readFileSync(path,'utf8')),loader:'js'};
    });
  }}]
};
export async function bundle(entry='worker.mjs'){
  return (await build({...options,entryPoints:[entry]})).outputFiles[0].contents;
}

export async function transactionBundle(local=false){
  let pins=null;
  if(local===true){
    const {contracts,chainId}=JSON.parse(readFileSync(new URL(
      '../../../integration/local-console/registration/disposable-runtime.json',import.meta.url)));
    if(chainId!=='0x539')throw Error('Unexpected local deployment');
    pins={chainId:1337,contracts:{
      CawUsernameRegistration:contracts.registry,TestCaw:contracts.token,
      FundedNames:{address:'0x9A676e781A523b5d0C0e43731313A708CB607508',
        runtimeKeccak256:'0xb03657c56408285bc07b1b57ac6daa37253018746c1b2276fd9b2f80976914f9'}
    }};
  }
  return (await build({...options,entryPoints:['transaction.mjs'],format:'esm',
    define:{__CAW_DISPOSABLE__:String(local===true),__CAW_PINS__:JSON.stringify(pins)}})).outputFiles[0].contents;
}
