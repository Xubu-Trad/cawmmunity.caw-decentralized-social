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
const options={
  absWorkingDir:dir,entryPoints:['worker.mjs'],platform:'browser',format:'iife',bundle:true,
  minify:true,write:false,legalComments:'inline',target:'es2022',
  alias:{'node:buffer':'buffer'},inject:['./bytes.mjs'],nodePaths:[dir+'node_modules'],
  plugins:[{name:'read-only',setup(ctx){
    ctx.onLoad({filter:/\.mjs$/},({path})=>{
      const transform=adapters[path.split(/[\\/]/).pop()];
      if(transform) return {contents:transform(readFileSync(path,'utf8')),loader:'js'};
    });
  }}]
};
export async function bundle(entry='worker.mjs'){
  return (await build({...options,entryPoints:[entry]})).outputFiles[0].contents;
}
