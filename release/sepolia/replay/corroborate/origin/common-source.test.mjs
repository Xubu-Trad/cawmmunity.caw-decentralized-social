// Synthetic local responses around public testnet headers. This is not an operator return.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,writeFileSync,linkSync,unlinkSync} from 'node:fs';
import {observe,compareLocal,examine} from './common-source.mjs';
import {commitLocal} from './common-private.mjs';
import {example,downloads} from './common-example.mjs';
import {stamp,encode,hash} from './collect.mjs';
import {tree} from '../../beacon/header.mjs';

const {policy,older,reference}=example(true);
const {header,bootstrap,two}=reference;
const message=downloads().one.update.data.finalized_header.beacon;
// The placeholder proposer signature is unused. Header identity comes from the message.
const selected={execution_optimistic:false,finalized:true,data:{canonical:true,root:tree(message),
  header:{message,signature:'0x'+'00'.repeat(96)}}};
const chain={data:{genesis_time:'1655733600',genesis_fork_version:'0x90000069',
  genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078'}};
const at=reference.at;
const before={data:{head_slot:String(Math.floor((at-stamp(0))/12)),sync_distance:'0',
  is_syncing:false,is_optimistic:false,el_offline:false}};
const record={schema:'caw/sepolia/operator-observation/1',network:11155111,began:at,at,chain,
  before,after:before,first:header,last:header,selected};
const state={execution_optimistic:false,finalized:false,data:two.data};
const sample={schema:'caw/sepolia/local-source/1',chain:11155111,first:record,second:record,state,
  reference:{schema:'caw/sepolia/window-local/1',chain:11155111,error:15,began:at,at,header,bootstrap},salt:'9'.repeat(64)};
function change(f){const x=JSON.parse(JSON.stringify(sample));f(x);return x}
const endpoint='/eth/v1/beacon/light_client/bootstrap/'+header.data.root;
const control='caw/sepolia/local-control/1';

test('operator export binds exact bytes into the existing private intake, never an independent verdict',()=>{
  const pin=Buffer.from(hash(encode(sample))+'\n');
  const res=compareLocal(encode(sample),encode(sample.reference),pin,at,'current');
  assert.equal(res.scope,'LOCAL_OBSERVATION_ONLY');
  assert.equal(res.initialTrustEstablished,false);assert.equal(res.independentCustody,false);
  assert.deepEqual(res.recent,policy.recent);
  const use={...policy,method:'outside',referencePin:res.referencePin};
  const group={schema:control,chain:11155111,earlier:['1'.repeat(64)],fresh:['2'.repeat(64)],excluded:['3'.repeat(64)]};
  const opened=commitLocal([use,older,sample.reference,group].map(encode),at+1,'5'.repeat(64));
  assert.equal(opened.ref.root,header.data.root);
  assert.throws(()=>compareLocal(encode(sample),encode(reference),pin,at,'current'));
  assert.throws(()=>compareLocal(encode(change(x=>x.salt='e'.repeat(64))),encode(sample.reference),pin,at,'current'));
  assert.throws(()=>examine(sample,at-1,'current'));
  assert.throws(()=>examine(sample,stamp(res.recent.slot)+1785,'current'));
  assert.equal(examine(sample,at+100000,'historical').scope,'HISTORICAL_ONLY');
});
test('no stale, unfinalized, conflicting or foreign client, no metadata fields',()=>{
  for(const f of [x=>x.state.execution_optimistic=true,x=>delete x.state.finalized,x=>x.first.chain.data.genesis_time='1',
    x=>x.first.after.data.is_optimistic=true,x=>x.second.before.data.el_offline=true,x=>x.first.before.data.is_syncing=true,
    x=>x.second.before.data.head_slot=String(+before.data.head_slot-1),x=>x.second.at+=46,
    x=>x.second.last=selected,x=>x.second.first.finalized=false,x=>x.state.data.finalized.root=selected.data.root,
    x=>x.state.data.previous_justified.root=selected.data.root,x=>x.first.before.identity='fake',
    x=>x.reference.error=1,x=>x.reference.header=selected,x=>x.reference.bootstrap=downloads().one.tip,
    x=>x.reference.bootstrap.data.current_sync_committee_branch.reverse(),x=>x.reference.operator='fake',
    x=>x.chain=1,x=>x.salt='0'.repeat(64)])assert.throws(()=>examine(change(f),at,'current'));
});

test('single explicitly chosen loopback port, fixed GETs only, no archive, cookies, redirects or fallback',async t=>{
  t.mock.method(Date,'now',()=>at*1000);
  for(const p of ['80','1234/','0','http://example.invalid','86599'])await assert.rejects(observe(p));
  const rows={'/eth/v1/beacon/genesis':chain,'/eth/v1/node/syncing':before,'/eth/v1/beacon/headers/finalized':header,
    '/eth/v1/beacon/headers/11912480':selected,'/eth/v1/beacon/states/head/finality_checkpoints':state,
    [endpoint]:bootstrap};
  let fail='';
  const calls=[];
  const s=createServer((req,res)=>{
    calls.push([req.method,req.url,req.headers.authorization,req.headers.cookie]);
    if(req.url===endpoint&&fail==='redirect'){res.writeHead(302,{location:'/unexpected'});res.end();return}
    res.setHeader('Content-Type',req.url===endpoint&&fail==='html'?'text/html':'application/json');
    res.end(req.url===endpoint&&fail==='large'?'x'.repeat(131073):JSON.stringify(rows[req.url]));
  });
  try{
    await new Promise((resolve,reject)=>s.on('error',reject).listen(0,'127.0.0.1',resolve));
    const port=String(s.address().port);
    const actual=await observe(port);
    assert.deepEqual({...actual,salt:sample.salt},sample);
    assert.equal(calls.length,14);
    assert.ok(calls.every(([m,url,a,b])=>m==='GET'&&!a&&!b&&Object.hasOwn(rows,url)));
    assert.equal(calls.filter(([,u])=>u===endpoint).length,1);
    for(fail of ['redirect','html','large'])await assert.rejects(observe(port));
    assert.ok(calls.every(([,url])=>Object.hasOwn(rows,url)));
  }finally{await new Promise(done=>s.close(done))}
});
test('offline comparison echoes no roots, user labels or pins and rejects linked or extra files',()=>{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'local-source-'));
  const pin=hash(encode(sample));
  const check=(mode,input=pin+'\n')=>spawnSync(process.execPath,[fileURLToPath(new URL('./common-source.mjs',import.meta.url)),mode],
    {input,encoding:'utf8',cwd:tmp.path,timeout:30000});
  try{
    const data=join(tmp.path,'source.json'),ref=join(tmp.path,'reference.json');
    writeFileSync(data,encode(sample),{mode:0o600});
    writeFileSync(ref,encode(sample.reference),{mode:0o600});
    const history=check('historical');
    assert.equal(history.status,0,history.stderr);
    assert.equal(history.stdout,'HISTORICAL_ONLY. No independent trust or custody claim.\n');
    const bad=result=>{
      assert.equal(result.status,2);assert.equal(result.stdout,'');
      assert.equal(result.stderr,'INCOMPLETE. Keep records local. No confirmation.\n');
    };
    bad(check('historical','f'.repeat(64)+'\n'));bad(check('historical',pin+'\nextra'));
    if(Date.now()/1000>=stamp(policy.recent.slot)+1785)bad(check('current'));
    const link=join(tmp.path,'extra');linkSync(ref,link);bad(check('historical'));unlinkSync(link);
    writeFileSync(ref,encode(reference));bad(check('historical'));
  }finally{tmp.remove()}
});
