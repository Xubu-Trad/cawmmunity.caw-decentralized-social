// Meter the exact local scenario. Neither the original runner nor its pins
// change. The temporary module must live by its imports and only in a fresh
// checkout. Never write the disposable calls or their signatures to a log.
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {sha,need} from './roots.mjs';
import {cwd,offline} from '../replay/onboard/source.mjs';
import {verifyFundedArtifacts} from '../funded-build.mjs';
const file=x=>fileURLToPath(new URL(x,import.meta.url));
const base=readFileSync(file('../funded-rehearsal.mjs'),'utf8');
const pin='75ef680264974b41949b0d7dce92be7e06fc22109c108e9cb693277c8e4e6bb3';
need(sha(base)===pin,'use the pinned scenario');
need(process.argv.length===3,'pass only the locally rebuilt four.json');
const local=resolve(process.argv[2]);
const artifacts=JSON.parse(readFileSync(local));
verifyFundedArtifacts(artifacts);
let text=base;
function change(match,replace){
  need(text.split(match).length===2,'meter match');
  text=text.replace(match,()=>replace);
}
change('const artifacts = compileFunded(process.argv[2]);',
  'const artifacts = JSON.parse(readFileSync(process.argv[2])); const readings=[];');
change('    compareBlocks(a, b);',[
  '    compareBlocks(a, b);',
  '    const second=await replica.getTransactionReceipt(tx.hash);',
  '    assert.equal(rc.gasUsed,second.gasUsed);',
  '    assert.equal(tx.value,0n);',
  '    readings.push({label,from:tx.from,to:tx.to,input:tx.data,nonce:tx.nonce,',
  '      anvil:Number(rc.gasUsed),block:height,ok:!!expected,',
  '      runtime:rc.contractAddress?keccak256(await source.getCode(rc.contractAddress)):null,',
  '      events:rc.logs.map(l=>[l.address,...l.topics,l.data])});'
].join('\n'));
change("console.log(JSON.stringify({scope:","console.log(JSON.stringify({readings,scope:");
const temporary=file('../meter-'+randomUUID()+'.mjs');
writeFileSync(temporary,text,{flag:'wx',mode:0o600});
let control;
try {
  const pipe={encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:480000,maxBuffer:4<<20};
  control=JSON.parse(execFileSync(process.execPath,[temporary,local],pipe));
}catch{
  throw Error('Local metering did not finish. Recheck the unchanged funded rehearsal.');
}finally{unlinkSync(temporary);}
const {readings,replayedBlocks,accounts,checkpoint}=control;
need(replayedBlocks===29&&readings.length===29&&checkpoint.height===27&&accounts.closed.backing===0,
  'unverified control');
function fork(rows){
  const data=execFileSync('go',['run','-mod=readonly',file('amsterdam.go')],{
    cwd,env:offline(),input:JSON.stringify(rows),encoding:'utf8',
    timeout:360000,maxBuffer:1048576,stdio:['pipe','pipe','inherit']});
  return JSON.parse(data);
}
const trial=fork(readings);
need(trial.length===29,'incomplete repricing');
const rows=readings.map(({label,block,ok,anvil},i)=>({label,block,ok,anvil,...trial[i]}));
need(rows.filter(x=>!x.ok).length===2,'rejections');
const manifest=readFileSync(file('../review/contracts.json'));
console.log(JSON.stringify({scope:'LOCAL_CANCUN_AND_AMSTERDAM',baseline:pin,
  contractRecordSha256:sha(manifest),contractAddressCount:4,
  independentOperators:false,publicTransactions:0,approvedWei:'0',
  rows,endingCredit:accounts.closed.credit,withdrawn:accounts.closed.withdrawn},null,2));
