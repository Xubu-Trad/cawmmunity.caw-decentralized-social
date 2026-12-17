// Made-up transfers. All egress disabled by design. No network, credentials,
// signed transaction bytes, or original users are needed to run this file.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {fromTables,fromProofs,fromTrialProofs} from './account.mjs';
import {project,answer} from './project.mjs';
import {start,next,repair} from './plan.mjs';
import {recover,split} from './pieces.mjs';
import {readState} from './read.mjs';
import {tableWitness,word,hash} from './trie.mjs';
import {inspectTrieProof} from '../../../../../reference/ethereum-state-proof.mjs';

const load=name=>readFileSync(new URL('../logbook/example/'+name,import.meta.url));
const end=JSON.parse(load('pins.json'));
const pins={point:12,name:'mist',...end};
const frame=load('after.json'),prior=load('before.json');
const {headers,state,posts}=split(frame),first=split(prior);
const blocks=load('blocks.ndjson');
const encode=arr=>Buffer.from(arr.map(v=>JSON.stringify(v)+'\n').join(''));
const {roles,responses,total,raw,retainedZero}=project(frame,pins,['mist','fern']);
const read=(list=responses,changes={})=>fromProofs([headers],roles,[encode(list)],{...pins,...changes});
const mutate=(edit)=>{const copy=structuredClone(responses);edit(copy);return copy;};
const bad='0x'+'66'.repeat(32);
const selections=['mist','fern'];

test('holdings-only has no publication or history assertions, even if every balance agrees',()=>{
  assert.equal(retainedZero,0);
  for(const [point,file,st] of [[11,prior,first.state],[12,frame,state]]){
    const at={...pins,point};
    const capture=project(file,at,selections);
    for(const name of selections){
      const p={...at,name};
      const full=readState(file,p);
      const {posts,...account}=full.account;
      assert.ok(posts.length);
      const copy=fromTables([blocks,st],p);
      const portable=fromProofs([blocks],roles,[capture.raw],p);
      for(const view of [copy,portable]){
        assert.equal(view.status,'INCOMPLETE_HISTORY');
        assert.equal(view.scope,'LOCAL_FUNDED_HOLDINGS_ONLY');
        assert.deepEqual(view.account,account);
        assert.deepEqual(view.pool,full.pool);
        assert.equal(view.walletTokens,full.walletTokens);
        assert.equal(view.walletNonce,full.walletNonce);
        assert.equal(view.checkedPublications,0);
        assert.equal('posts' in view.account,false);
        for(const flag of ['accountHistoryComplete','tipAuthenticationEstablished','transferHistoryRecovered',
          'operatorIndependenceProved','signingAuthorityRecovered','publicFinality','transactionReplay','aggregateCustodyProved'])
          assert.equal(view[flag],false);
      }
    }
  }
});
test('full reader still stops on absent publications, explicit account mode refuses to mix the streams',()=>{
  assert.throws(()=>recover([headers,state],pins),/missing publication/);
  assert.deepEqual(recover([headers,state,posts],pins),frame);
  assert.throws(()=>fromTables([headers,state,posts],pins),/exclude publications/);
  assert.throws(()=>fromProofs([headers,state],roles,[raw],pins),/headers only/);
  assert.throws(()=>fromProofs([headers,posts],roles,[raw],pins),/exclude publications/);
});
test('a sparse view needs a real path for zero. removing a response cannot produce an empty wallet',()=>{
  const compact=project(frame,pins,['mist']);
  let zeros=0,required=0;
  for(let i=0;i<compact.responses.length;i++){
    const part=compact.responses[i];
    for(let j=0;j<part.storageProof.length;j++){
      const c=structuredClone(compact.responses);
      if(c[i].storageProof[j].value==='0x0')zeros++;
      c[i].storageProof.splice(j,1);
      assert.throws(()=>read(c),/missing holding path/);
      required++;
    }
  }
  assert.ok(zeros>0);
  assert.equal(required,compact.total);
});
test('mixed responses, duplicate paths and transport envelopes restore the same view without exposing a selection',()=>{
  const wrappers=responses.map((result,id)=>({id,jsonrpc:'2.0',result})).reverse();
  const other=fromProofs([blocks],roles,[encode(wrappers.slice(1)),encode(wrappers.slice(0,1)),raw],pins);
  assert.deepEqual(other,read());
  assert.equal(other.checkedSlots,total);
  for(const name of selections)assert.equal(raw.includes(Buffer.from(name)),false);
  assert.throws(()=>read([{jsonrpc:'2.0',result:responses[0],error:{}}]));
});
test('unproven account, program, slot, value, block and name are not allowed to fill a gap',()=>{
  for(const change of [
    x=>x[0].address='0x'+'44'.repeat(20),
    x=>x[0].storageProof[0].value='0x2137',
    x=>x[0].storageProof[0].key=bad,
    x=>x[0].storageProof[0].proof.pop(),
    x=>x[0].accountProof.pop(),
    x=>x[0].storageHash=bad,
    x=>x[0].codeHash=bad,
    x=>x[0].storageProof.push(x[0].storageProof[0]),
    x=>x.splice(1,1)
  ])assert.throws(()=>read(mutate(change)));
  assert.throws(()=>read(responses,{tip:bad}));
  assert.throws(()=>read(responses,{binding:bad.slice(2)}));
  assert.throws(()=>read(responses,{name:'unknown'}));
  assert.throws(()=>fromProofs([blocks],roles.toReversed(),[raw],pins));
  assert.throws(()=>fromProofs([blocks],roles,[raw],{...pins,point:11}));
  assert.throws(()=>fromTables([first.state,blocks],pins));
  assert.throws(()=>fromProofs([headers],roles,[Buffer.from([255])],pins));
  assert.throws(()=>fromProofs([headers],roles,[Buffer.alloc(8388609)],pins));
});
test('trial-only zeros cannot pass as ordinary responses or as proofs of absent keys',()=>{
  const p=responses.flatMap(row=>row.storageProof.map(s=>[row.address,s])).find(([,s])=>s.value==='0x0');
  assert.ok(p);
  const marker=encode([['local-zero-v1',p[0],p[1].key,p[1].proof]]);
  assert.throws(()=>fromProofs([headers],roles,[marker,raw],pins));
  assert.throws(()=>fromTrialProofs([headers],roles,[marker,raw],pins),/trial zero/);
  const k=word(7n),index=tableWitness([[hash(k),'0x0']]);
  const leaf=inspectTrieProof(index.root,hash(k),index.proof(k).proof);
  assert.deepEqual(leaf,{exists:true,value:'0x80'});
  assert.equal(inspectTrieProof(index.root,hash(word(8n)),index.proof(word(8n)).proof).exists,false);
});
test('stdin selection, explicit mode and a private file boundary. failed reads emit no owner or balances',t=>{
  const run=(mode,files,name='mist')=>spawnSync(process.execPath,[fileURLToPath(new URL('./account.mjs',import.meta.url)),mode,
    '12','12',pins.tip,pins.binding,...files],{input:name+'\n',encoding:'utf8'});
  const dir=mkdtempSync(join(tmpdir(),'example-names-'));
  const saved=[];
  t.after(()=>{for(const f of saved)unlinkSync(f);rmdirSync(dir)});
  const save=(label,bytes)=>{const p=join(dir,label);writeFileSync(p,bytes,{flag:'wx',mode:0o600});saved.push(p);return p};
  const h=save('h',headers),s=save('s',state),q=save('q',raw),r=save('r',JSON.stringify(roles));
  for(const [mode,files] of [['proofs',[r,q,'--',h]],['tables',[s,h]]]){
    const ok=run(mode,files);
    assert.equal(ok.status,0);
    assert.deepEqual(JSON.parse(ok.stdout).account,read().account);
    const no=run(mode,files,'unknown');
    assert.equal(no.status,1);
    assert.equal(no.stdout,'');
    assert.match(no.stderr,/^INCOMPLETE/);
    assert.doesNotMatch(no.stderr,/unknown|0x|\.ndjson/);
  }
  assert.equal(run('read',[s,h]).status,1);
  assert.equal(run('proofs',[r,q,h]).status,1);
});

test('two bounded rounds pin every request to the selected header. No role weights are trusted in advance',()=>{
  let nextCount=0;
  for(const [point,file] of [[11,prior],[12,frame]])for(const name of selections){
    const p={...end,point,name};
    const questions=start([blocks],roles,p);
    assert.equal(questions.length,4);
    const first=answer(file,{...end,point},questions);
    const more=next([blocks],roles,[first.raw],p);
    const replies=[first.raw];
    for(const q of [...questions,...more]){
      assert.equal(q.method,'eth_getProof');
      assert.equal(q.params[2].requireCanonical,true);
      assert.equal(q.params[2].blockHash,questions[0].params[2].blockHash);
      assert.equal(q.params[2].blockHash===p.tip,point===12);
      assert.ok(q.params[1].length>0&&q.params[1].length<=16);
      assert.ok(q.params[1].every(k=>/^0x[0-9a-f]{64}$/.test(k)));
      assert.ok(!JSON.stringify(q).includes(name));
    }
    if(more.length){
      nextCount++;
      assert.throws(()=>fromProofs([blocks],roles,replies,p),/missing holding path/);
      replies.push(answer(file,{...end,point},more).raw);
    }
    const view=fromProofs([blocks],roles,replies,p);
    assert.deepEqual(view.account,fromTables([blocks,split(file).state],p).account);
    assert.equal(view.publicationsRead,false);
    assert.equal(view.account.Stake!=='0',!!more.length);
  }
  assert.ok(nextCount>0);
});
test('never issue a further plan on unverified, incomplete or ambiguous input',()=>{
  const list=start([blocks],roles,pins);
  const first=answer(frame,pins,list);
  for(const field of [{tip:bad},{binding:bad.slice(2)},{name:'?'}])
    assert.throws(()=>start([blocks],roles,{...pins,...field}));
  for(const change of ['latest',{blockHash:pins.tip,requireCanonical:false},
    {blockHash:bad,requireCanonical:true},{blockHash:pins.tip,requireCanonical:true,blockNumber:'latest'}]){
    const changed=structuredClone(list);
    changed[0].params[2]=change;
    assert.throws(()=>answer(frame,pins,changed));
  }
  assert.throws(()=>start([blocks,state],roles,pins),/headers only/);
  assert.throws(()=>next([blocks],roles,[first.raw],{...pins,name:'absent'}));
  assert.throws(()=>next([blocks],roles,[first.raw],{...pins,point:11}));
  for(const corrupt of [r=>r[0].storageProof.pop(),r=>r[2].storageProof[0].value='0xdead',
    r=>r[3].storageProof.length=0,r=>r[1].accountProof.pop(),r=>r.splice(1,1)]){
    const data=structuredClone(first.responses);
    corrupt(data);
    assert.throws(()=>next([blocks],roles,[encode(data)],pins));
  }
});

test('replacement archive sees only the missing keys and never supplies the anchor',()=>{
  const list=start([blocks],roles,pins);
  const first=answer(frame,pins,list);
  const second=next([blocks],roles,[first.raw],pins);
  const complete=second.length?[first.raw,answer(frame,pins,second).raw]:[first.raw];
  // Simulate a missing role and a missing zero cell, then read the same
  // exact snapshot from an alternative source in a different order.
  for(const q of [...list,...second])for(const slot of q.params[1]){
    const rows=complete.flatMap(raw=>raw.toString().trimEnd().split('\n').map(line=>JSON.parse(line)));
    const surviving=rows.map(row=>({...row,storageProof:row.storageProof.filter(s=>
      row.address!==q.params[0]||s.key!==slot)})).filter(row=>row.storageProof.length);
    const files=[encode(surviving)];
    const ask=repair([blocks],roles,files,pins);
    assert.equal(ask.length,1);
    assert.deepEqual(ask[0].params,[q.params[0],[slot],q.params[2]]);
    const done=[answer(frame,{...end,point:pins.point},ask).raw,...files];
    assert.deepEqual(repair([blocks],roles,done,pins),[]);
    assert.deepEqual(fromProofs([blocks],roles,done,pins).account,read().account);
  }
  assert.deepEqual(repair([blocks],roles,[encode(first.responses.slice(1))],pins)[0].params,list[0].params);
  const forged=structuredClone(first.responses);
  forged[0].storageProof[0].value='0x55';
  assert.throws(()=>repair([blocks],roles,[encode(forged)],pins));
  assert.throws(()=>repair([blocks],roles,[first.raw],{...pins,tip:bad}));
});

test('fresh processes can request, repair and read from envelopes without receiving the name at the archive',t=>{
  const scratch=mkdtempSync(join(tmpdir(),'offline-proofs-'));
  const saved=[];
  t.after(()=>{for(const f of saved)unlinkSync(f);rmdirSync(scratch)});
  const save=(label,bytes)=>{
    const path=join(scratch,label);
    writeFileSync(path,bytes,{flag:'wx',mode:0o600});
    saved.push(path);
    return path;
  };
  const h=save('blocks',blocks),r=save('programs',JSON.stringify(roles));
  const call=(file,action,files,changes={})=>spawnSync(process.execPath,[
    fileURLToPath(new URL(file,import.meta.url)),action,'12','12',changes.tip||pins.tip,pins.binding,r,...files
  ],{input:'mist\n',encoding:'utf8',timeout:30000});
  const requests=(action,files)=>{
    const res=call('plan.mjs',action,files);
    assert.equal(res.status,0);
    assert.doesNotMatch(res.stdout,/mist|fern|balance|nonce|owner/);
    return res.stdout.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
  };
  const answers=(label,list)=>{
    // No name goes to the holder function. Only the fixed point, anchors
    // and requested proof keys are passed across the simulated boundary.
    const out=answer(frame,{...end,point:12},list);
    assert.equal(out.retainedZero,0);
    return save(label,encode(out.responses.map((result,i)=>({jsonrpc:'2.0',id:list[i].id,result}))));
  };
  const initial=requests('start',[h]);
  const available=answers('available',initial.slice(0,3));
  const fix=requests('repair',[available,'--',h]);
  assert.deepEqual(fix.map(q=>q.params),[initial[3].params]);
  const recovered=answers('other',fix);
  const replies=[available,recovered];
  const further=requests('next',[...replies,'--',h]);
  assert.ok(further.length);
  const more=answers('more',further);
  const all=[more,...replies,'--',h];
  assert.deepEqual(requests('repair',all),[]);
  const readBack=call('account.mjs','proofs',all);
  assert.equal(readBack.status,0);
  assert.deepEqual(JSON.parse(readBack.stdout).account,read().account);
  for(const result of [call('account.mjs','proofs',[available,'--',h]),
    call('plan.mjs','start',[h],{tip:bad}),call('plan.mjs','next',[available,'--',h])]){
    assert.equal(result.status,1);
    assert.equal(result.stdout,'');
    assert.doesNotMatch(result.stderr,/0x|mist|fern|offline-proofs-/);
  }
});
