// Strictly historical EIP-4788 controls. There is deliberately no mapping
// from a synthetic funded exercise to a public CAW account.
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';
import {materialize,unpack} from '../onboard/stateless.mjs';
import {pinned} from '../onboard/checkpoint.mjs';
import {rebuild} from '../onboard/account.mjs';
import {verify} from '../receipts/recover.mjs';
import {verifySource} from './sources.mjs';
import {compare,readEels} from './reads.mjs';

const {keccak256,decodeRlp}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const expected=[
  [12332195,'12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73'],
  [12333044,'9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d']
];
const check=ok=>{if(!ok)throw Error('Historical account check incomplete');};

export async function run(options,engine,archive,finality){
  const work=mkdtempSync(join(tmpdir(),'caw-roots-'));
  try{
    const auth=await verifySource(options);
    const targets=expected.map(([block,inputSha256])=>{
      const copy=(file,folder,limit)=>{
        const data=snapshot(join(folder,file),limit);
        const path=join(work,file);
        writeFileSync(path,data,{mode:0o600,flag:'wx'});
        return path;
      };
      return {block,inputSha256,input:copy(block+'.ssz',archive,16*1048576),
        finality:copy(block+'.json',finality,1048576)};
    });
    // Run #80 unchanged, including all receipt bytes and the requested state tape.
    const result=await verify({policyFile:join(options.dir,'policy.json'),dir:join(options.dir,'head'),
      pin:options.pin,periods:options.periods,engine,targets});
    check(result.result==='PASS_WITHIN_SCOPE' && result.blocks.length===targets.length &&
      isDeepStrictEqual(result.checkpoint,auth.report));
    for(const [index,target] of targets.entries()){
      const {block,input,inputSha256,finality:proof}=target;
      const matched=result.blocks[index];
      const dir=join(work,String(block));
      const bytes=snapshot(input,16*1048576);
      check(matched.block===block && matched.inputSha256===inputSha256 &&
        matched.reads==='beacon' && sha(bytes)===inputSha256);
      const header=decode(snapshot(proof)).execution;
      const parent=unpack(bytes,header).witness.headers.at(-1);
      check(keccak256(parent)===header.parentHash && header.hash===matched.hash &&
        header.stateRoot===matched.stateRoot);
      const anchors=[[header.parentHash,decodeRlp(parent)[3]],[header.hash,header.stateRoot]];
      await materialize(auth.file,auth.receipt,auth.fingerprint,proof,input,inputSha256,dir);
      const tape=await pinned(auth.file,auth.receipt,auth.fingerprint,link=>rebuild(dir,link,null,null));
      const raw=snapshot(join(dir,'beacon-reads.json'));
      check(sha(raw)===tape.transcriptSha256 && sha(raw)===matched.transcriptSha256 &&
        isDeepStrictEqual(tape.summary,matched.summary));
      const rows=decode(raw);
      const reply=readEels({...engine.eels,work,rows,anchors,file:input});
      const reads=compare(rows,anchors,reply,matched);
      check(reads.matched===tape.count && reads.proofs===2 && reads.slots===4);
      matched.accounts={scope:'BEACON_ROOTS_ONLY',engines:['Geth','EELS'],anchors,...reads};
    }
    return {...result,source:auth.source,publicFundedAccountVerified:false};
  }finally{rmSync(work,{recursive:true,force:true});}
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [configFile,configSha256,dir,periods,sourceSha256,pin,archive,finality,...other]=process.argv.slice(2);
    const {CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,CAW_EELS_PYTHON:python,CAW_EELS_SOURCE:source}=process.env;
    check(finality && !other.length && source && python && binary && binarySha256);
    const result=await run({configFile,configSha256,dir,periods,sourceSha256,pin},
      {binary,binarySha256,eels:{python,source}},archive,finality);
    console.log(JSON.stringify(result,null,2));
  }catch{
    console.error('INCOMPLETE. Check the source pins, history, archive digests and execution environments.');
    process.exitCode=1;
  }
}
