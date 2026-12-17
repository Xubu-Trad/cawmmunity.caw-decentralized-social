// Fixture privileges end here. Only the zero-signer replica supplies reads.
// The separate reader receives no request reference or deployment hint.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {realpathSync,writeFileSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {eth} from '../pilot/roots.mjs';
import {json} from '../pilot/history-reader.mjs';
import {recordReads} from './archive.mjs';
const here=x=>fileURLToPath(new URL(x,import.meta.url));
export function fresh(local,path,name,anchor){
  const permit=['../../../','../../../integration/local-console/node_modules',
    '../../../integration/local-console/registration/node_modules','../browser/node_modules']
    .map(x=>realpathSync(here(x)));
  const args=['--permission',...[...permit,local,path].map(p=>'--allow-fs-read='+p),
    here('reader.mjs'),local,path,name,String(anchor.number),anchor.hash];
  return JSON.parse(execFileSync(process.execPath,args,{cwd:here('./'),timeout:120000,
    env:{PATH:process.env.PATH},encoding:'utf8',stdio:['ignore','pipe','inherit'],maxBuffer:1048576}));
}

export async function take({rpc,head,path,local}){
  assert.deepEqual(await rpc('eth_accounts',[]),[]);
  const anchor={number:Number(head.number),hash:head.hash},name='nightjar';
  const artifacts=JSON.parse(readFileSync(local));
  const {report,bytes,recent}=await recordReads(rpc,{anchor,name,artifacts});
  writeFileSync(path,bytes,{mode:0o600,flag:'wx'});
  const check=fresh(local,path,name,anchor);
  assert.deepEqual(check.report,JSON.parse(json(report)));
  assert.deepEqual(check.recent,recent);
  assert.equal(check.result,'PASS_WITHIN_SCOPE');
  assert.equal(report.current.epoch,2n);
  assert.equal(report.posts.length,2);
  assert.deepEqual(report.posts.map(x=>x.body),['The watch begins.','A new keeper.']);
  assert.deepEqual(report.owners.map(x=>x.block),[7,20]);
  assert.deepEqual(report.failed,[21,22]);
  assert.equal(report.owners[1].credit,eth.parseEther('109900'));
  assert.equal(report.owners[1].stake,eth.parseEther('100'));
  return report;
}
