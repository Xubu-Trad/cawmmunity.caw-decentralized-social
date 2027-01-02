// Public Sepolia bytes. Every observation, salt, receipt, operator label,
// clock and server below is fictional. Nothing here is an outside result.
import assert from 'node:assert/strict';
import test from 'node:test';
import {finalSync,pairCases} from './final-sync.fixture.mjs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtempDisposableSync,mkdirSync,openSync,closeSync,readdirSync,
  chmodSync,readFileSync,writeFileSync,linkSync,unlinkSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {hash,encode,stamp} from './collect.mjs';
import {genesis} from './parent-line.mjs';
import {executionNote,observeExecution} from './execution-view.mjs';
import {tree,readHeader} from '../../beacon/header.mjs';
import {age,chain} from './common-window.mjs';
import {refusedByNative} from '../reader-failure.mjs';
import {beforeArchive,readNative} from './retained-start.mjs';

const json=name=>JSON.parse(readFileSync(new URL('direct-example/'+name+'.json',import.meta.url)));
const id=s=>s.repeat(64),pin=b=>Buffer.from(hash(b)+'\n');
const ref=json('reference'),slot=Number(ref.header.data.header.message.slot);
const methods=['eth_chainId','eth_syncing','eth_getBlockByNumber','eth_syncing',
  'eth_chainId','eth_getBlockByNumber','eth_syncing','eth_chainId'];
const asks=methods.map((method,i)=>({jsonrpc:'2.0',id:i+1,method,
  params:method==='eth_getBlockByNumber'?['finalized',false]:[]}));
function sample(){
  const packets=['publicnode','lodestar'].map(json);
  for(const v of packets){
    v.schema='caw/sepolia/window-linked/1';
    delete v.arrived;
  }
  const first=ref.at,last=Math.min(...packets.map(p=>p.began))-31;
  const now=Math.max(...packets.map(p=>p.end))+1;
  const sync={data:{head_slot:String(Math.floor((first-stamp(0))/12)),sync_distance:'0',
    is_syncing:false,is_optimistic:false,el_offline:false}};
  const state={execution_optimistic:false,finalized:false,data:ref.two.data};
  const a={schema:'caw/sepolia/local-outside-view/1',chain,began:first,times:Array(6).fill(first),
    observations:[{data:genesis},sync,ref.header,state,ref.header,sync],salt:id('a')};
  const e={schema:'caw/sepolia/local-execution-view/1',chain,began:last,times:Array(8).fill(last),
    entries:asks.map(query=>({query,value:query.method==='eth_chainId'?'0xaa36a7':
      query.method==='eth_syncing'?false:packets[0].execution})),salt:id('b')};
  const groups={schema:'caw/sepolia/local-control/1',chain,
    earlier:[id('1')],fresh:[id('2')],excluded:[id('3')]};
  return structuredClone({a:JSON.parse(JSON.stringify(a)),e:JSON.parse(JSON.stringify(e)),
    groups,bootstrap:ref.bootstrap,packets,now});
}
function sources({a,e,groups}){
  const left=encode(a),right=encode(e);
  return [pin(left),left,pin(right),right,encode(groups)];
}
function check(x){return beforeArchive(sources(x),x.now)}

test('native observations derive the two expected notes without reading the proposed history',()=>{
  const v=sample();
  delete v.bootstrap;
  delete v.packets;
  const report=check(v);
  assert.equal(report.first.root,ref.header.data.root);
  assert.equal(report.first.slot,slot);
  assert.equal(report.witness.height,12451322);
  assert.equal(report.witness.hash,v.e.entries[2].value.hash);
  assert.equal(report.until,stamp(slot)+1785);
  assert.deepEqual(Object.keys(report).sort(),['first','groups','until','witness']);
});

test('substituted retained bytes stop even when the replacement is self-consistent',()=>{
  for(const which of [1,3]){
    const v=sample(),files=sources(v),item=JSON.parse(files[which]);
    item.salt=id('d');files[which]=encode(item);
    assert.throws(()=>beforeArchive(files,v.now),/outside bytes|execution bytes/);
    // Replacing the separate receipt too can fool local checks.
    files[which-1]=pin(files[which]);
    assert.equal(beforeArchive(files,v.now).first.slot,slot);
  }
  const v=sample(),files=sources(v);
  files[3]=Buffer.concat([files[3],Buffer.from(' ')]);
  files[2]=pin(files[3]);
  assert.throws(()=>beforeArchive(files,v.now));
});

test('reject optimistic headers, wrong chain, changed request, syncing and false finality claims',()=>{
  for(const change of [
    v=>v.a.observations[2].execution_optimistic=true,
    v=>v.a.observations[4].finalized=false,
    v=>v.a.observations[0].data.genesis_time='1',
    v=>v.e.entries[2].query.params=['latest',false],
    v=>v.e.entries[5].query.params=['safe',false],
    v=>v.e.entries[5].query.params=['finalized',true],
    v=>v.e.entries[5].query.id=3,
    v=>v.e.entries[3].value={startingBlock:'0x0'},
    v=>v.e.entries[6].value=true,
    v=>v.e.entries[7].value='0x1',
    v=>v.e.entries[2].value.transactions=[],
    v=>v.e.entries[2].value.stateRoot='0x'+id('b'),
    v=>v.e.entries[5].value=v.e.entries[5].value.hash,
    v=>v.e.entries.pop(),v=>v.e.extra='local-only',
    v=>v.e.salt=v.a.salt,v=>v.groups.earlier.push(id('3')),
    v=>v.groups.fresh=v.groups.earlier
  ]){
    const v=sample();change(v);assert.throws(()=>check(v));
  }
});

test('use the full capture interval, reject overlap, backwards steps and the exact deadline',()=>{
  const v=sample(),at=v.e.began;
  v.now=stamp(slot)+1784;
  assert.equal(check(v).until,v.now+1);
  v.now++;assert.throws(()=>check(v));
  for(const f of [
    x=>x.e.times[4]--,x=>x.e.began-=46,x=>x.e.times[7]=x.now+1,
    x=>{x.e.began=ref.at+30;x.e.times.fill(ref.at+31)}
  ]){
    const x=sample();f(x);assert.throws(()=>check(x));
  }
  const z=sample();
  z.e.began=ref.at+31;
  z.e.times.fill(ref.at+32);
  assert.equal(check(z).witness.observedAt,ref.at+32);
  assert(at>ref.at+32);
});

const localFile=name=>fileURLToPath(new URL(name,import.meta.url));
function fakeClock(name,at,args=[]){
  const url=new URL(name,import.meta.url);
  // Simulated clock in test children only. Neither real program takes a time.
  return ['--input-type=module','-e',
    'const tick=process.hrtime.bigint,t=tick();Date.now=()=>'+at*1000+'+Number((tick()-t)/1000000n);'+
    'process.argv=[process.execPath,...'+JSON.stringify([localFile(name),...args])+'];'+
    'await import('+JSON.stringify(url.href)+');'];
}

async function service(run){
  const config={seen:[],fail:''},block=sample().e.entries[2].value;
  const http=createServer(async(req,res)=>{
    const parts=[];for await(const b of req)parts.push(b);
    const q=JSON.parse(Buffer.concat(parts));
    config.seen.push({query:q,method:req.method,path:req.url,auth:req.headers.authorization,
      cookie:req.headers.cookie,referer:req.headers.referer});
    const envelope={jsonrpc:'2.0',id:q.id,result:q.method==='eth_chainId'?'0xaa36a7':
      q.method==='eth_syncing'?false:{...block,transactions:['fictional-private-marker'],uncles:[]}};
    res.setHeader('content-type','application/json');
    if(q.id===3)switch(config.fail){
      case 'redirect':res.writeHead(302,{location:'/other'});res.end();return;
      case 'id':envelope.id=4;break;
      case 'mixed':envelope.error={code:1};break;
      case 'type':res.setHeader('content-type','text/html');break;
      case 'long':res.end(' '.repeat(524289));return;
      case 'bom':res.end('\ufeff'+JSON.stringify(envelope));return;
      case 'duplicate':res.end('{"id":3,"id":3,"jsonrpc":"2.0","result":'+JSON.stringify(block)+'}');return;
    }
    res.end(JSON.stringify(envelope));
  });
  await new Promise((ok,bad)=>http.once('error',bad).listen(0,'127.0.0.1',ok));
  try{await run(String(http.address().port),config)}
  finally{http.closeAllConnections();await new Promise(done=>http.close(done))}
}

test('execution client requests only fixed finalized headers and status from one local port',async()=>{
  await service(async(port,c)=>{
    for(const bad of ['',null,port+'/','22','0','65536','localhost:8545','0'+port]){
      await assert.rejects(observeExecution(bad));
    }
    assert.deepEqual(c.seen,[]);
    const dir=mkdtempDisposableSync(join(tmpdir(),'execution-view-'));
    function collect(){
      const when=sample().e.began;
      const child=spawn(process.execPath,fakeClock('./common-source.mjs',when,['observe-execution',port]),
        {cwd:dir.path,stdio:['ignore','pipe','pipe'],timeout:30000});
      let out='',err='';
      child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);
      return new Promise((resolve,reject)=>{
        child.once('error',reject);
        child.once('close',status=>resolve({out,err,status}));
      });
    }
    try{
      const r=await collect();
      assert.deepEqual(r,{status:0,out:'LOCAL EXECUTION VIEW ONLY. Retain the pin separately. No trust claim.\n',err:''});
      const data=readFileSync(join(dir.path,'execution-view.json'));
      const retained=readFileSync(join(dir.path,'keep-apart.txt'));
      assert(!data.includes('fictional-private-marker'));
      assert.equal(JSON.parse(executionNote(data,retained,sample().now)).height,12451322);
      assert.deepEqual(readdirSync(dir.path).sort(),['execution-view.json','keep-apart.txt']);
      assert.deepEqual(c.seen,asks.map(query=>({query,method:'POST',path:'/',auth:undefined,
        cookie:undefined,referer:undefined})));
      assert.equal((await collect()).status,2);
      assert.equal(c.seen.length,8);
      assert.deepEqual(readFileSync(join(dir.path,'execution-view.json')),data);
    }finally{dir.remove()}
  });
});

test('bad HTTP or RPC replies stop without redirects, retries or another target',async()=>{
  await service(async(port,c)=>{
    for(const reason of ['redirect','id','mixed','type','long','bom','duplicate']){
      c.fail=reason;c.seen.length=0;
      await assert.rejects(observeExecution(port));
      assert.deepEqual(c.seen.map(x=>x.query),asks.slice(0,3));
    }
  });
});

test('owner-only offline check separates preflight and verified history without a clock or output file',()=>{
  const base=mkdtempDisposableSync(join(tmpdir(),'retained-check-'));
  const empty=join(base.path,'empty');mkdirSync(empty,{mode:0o700});
  const v=sample();
  const input=[...sources(v),encode(v.bootstrap),...v.packets.map(encode)];
  const files=input.map((buf,i)=>{
    const file=join(base.path,'input'+i);
    writeFileSync(file,buf,{mode:0o600});return file;
  });
  function attempt({paths=files,mode=[],when=v.now,edit=-1,expected=''}={}){
    const fds=paths.map((path,i)=>openSync(path,i===edit?'r+':'r'));
    try{
      const r=spawnSync(process.execPath,fakeClock('./retained-start.mjs',when,mode),{
        encoding:'utf8',cwd:empty,timeout:150000,stdio:[fds[0],'pipe','pipe',...fds.slice(1)]});
      assert.equal(r.status,expected?0:2);
      assert.equal(r.stdout,expected);
      assert.equal(r.stderr,expected?'':'INCOMPLETE. No starting point accepted.\n');
      assert.deepEqual(readdirSync(empty),[]);
    }finally{fds.forEach(fd=>closeSync(fd))}
  }
  try{
    attempt({paths:files.slice(0,5),mode:['observations'],
      expected:'Input bytes agree. Original saves unconfirmed. No history read or origin established.\n'});
    attempt({expected:'History agrees with both input files. Original saves, origin and custody remain unconfirmed.\n'});
    attempt({paths:files.slice(0,5)});
    attempt({mode:['historical']});
    attempt({when:stamp(slot)+1785});
    attempt({edit:2});
    attempt({paths:[...files.slice(0,-1),files[6]]});
    chmodSync(files[3],0o640);attempt();chmodSync(files[3],0o600);
    linkSync(files[0],join(base.path,'linked'));attempt();unlinkSync(join(base.path,'linked'));
    assert.deepEqual(files.map(p=>readFileSync(p)),input);
    writeFileSync(files[6],encode({...v.packets[0],began:v.e.times.at(-1)+30}));
    attempt();
    writeFileSync(files[6],input[6]);
    // A locally coherent alternative header and a matching replacement
    // receipt pass syntax checks. They must contradict the execution proof.
    const alternate=sample(),o=alternate.a.observations;
    const old=o[2].data.root;
    o[2].data.header.message.body_root='0x'+id('7');
    const root=tree(o[2].data.header.message);
    assert.notEqual(root,old);
    o[2].data.root=root;
    o[4]=structuredClone(o[2]);
    for(const item of Object.values(o[3].data))if(item.root===old)item.root=root;
    const changed=sources(alternate);
    assert.equal(check(alternate).first.root,root);
    writeFileSync(files[0],changed[0]);
    writeFileSync(files[1],changed[1]);
    attempt();
    writeFileSync(files[0],input[0]);writeFileSync(files[1],input[1]);
    writeFileSync(files[2],input[0]);attempt();
  }finally{base.remove()}
});

// This is an old public client configuration, never a fallback trust root.
test('a real header agrees with a published client root, yet cannot establish a recent starting point',()=>{
  const f=jsonExpired();
  assert.equal(f.scope,'PUBLIC_EXPIRED_HEADER_ONLY');
  assert.equal(f.chain,chain);
  assert.equal(f.revision,'088f19ee9066dc5993a8fd1f7f9df38108c911d4');
  const {root,slot:was,message}=readHeader(f.header);
  assert.equal(root,'0x4065c2509eaa15dbe60e1f80cff5205a532aa95aaa1d73c1c286f7f8535555d4');
  assert.equal(was,8628416);
  assert.deepEqual(readNative([message],[]),[{slot:was,hash:root}]);
  // Check actual age independently of the additional supported-fork restriction.
  assert.equal(f.readAt-stamp(was),39489428);
  assert(f.readAt+15>=stamp(was)+1800);
  assert.equal(age(was,f.readAt,f.readAt,15),false);
  const changed=jsonExpired().header;
  changed.data.header.message.proposer_index='112';
  assert.throws(()=>readHeader(changed));
});
function jsonExpired(){
  return JSON.parse(readFileSync(new URL('./first-evidence/expired-header.json',import.meta.url)));
}

test('Geth independently reconstructs both native identifiers with the two claimed hashes withheld',()=>{
  const v=sample();
  const b=[2,4].map(i=>v.a.observations[i].data.header.message);
  const e=[2,5].map(i=>{
    const {hash:expected,...raw}=v.e.entries[i].value;
    assert.equal(expected,v.packets[0].execution.hash);
    return raw;
  });
  const [first,second,third,fourth]=readNative(b,e);
  assert.deepEqual(first,second);assert.deepEqual(third,fourth);
  assert.equal(first.hash,v.a.observations[2].data.root);
  assert.equal(third.hash,v.packets[0].execution.hash);
  assert.throws(()=>readNative(b,[v.e.entries[2].value,e[1]]),refusedByNative);
  const changed={...e[1],stateRoot:'0x'+id('d')};
  assert.throws(()=>readNative(b,[e[0],changed]),refusedByNative);
  assert.throws(()=>readNative(b.slice(0,1),e),refusedByNative);
  b[1].body_root='0x'+id('d');
  assert.throws(()=>readNative(b,e),refusedByNative);
});

test('execution capture can leave matching local files after an unconfirmed final sync',async()=>{
  const clock=sample().e.began;
  const outputs=['execution-view.json','keep-apart.txt'];
  let baseline;
  await service(async(port,c)=>{
    for(const scenario of pairCases){
      c.seen.length=0;
      const dir=mkdtempDisposableSync(join(tmpdir(),'execution-end-'));
      try{
        const left=await finalSync(clock,dir.path,['observe-execution',port],outputs,scenario);
        assert.deepEqual(c.seen,asks.map(query=>({query,method:'POST',path:'/',
          auth:undefined,cookie:undefined,referer:undefined})));
        if(!left)continue;
        const [bytes,receipt]=outputs.map(name=>readFileSync(join(dir.path,name)));
        assert(!bytes.includes('fictional-private-marker'));
        assert.deepEqual(receipt,pin(bytes));
        const note=executionNote(bytes,receipt,clock);
        if(scenario==='complete')baseline=note;
        else assert.deepEqual(note,baseline);
      }finally{dir.remove()}
    }
  });
  assert.equal(JSON.parse(baseline).height,12451322);
});
