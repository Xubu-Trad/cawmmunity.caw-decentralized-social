// Private practice with public receipt vectors and optionally two separately
// recreated legacy histories. This cannot stand in for independent custody.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempDisposableSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir,networkInterfaces} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {data,hash,rlp,trialHeaders} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {rawData,derivedData,produce,endpoint} from './custody-archive-fixture.mjs';
import {encode,openParts,rebuild,run,settings,put,pin} from './range-reader.mjs';

const path=f=>fileURLToPath(new URL(f,import.meta.url));
const fresh=()=>randomBytes(32).toString('hex');
const raw=x=>Buffer.concat(x.map(encode));
const marker='0x'+Buffer.from('CAW/DERIVED-PRACTICE/1').toString('hex');
const hex=n=>'0x'+n.toString(16);
const rlpNumber=n=>'0x'+n.toString(16).padStart(Math.ceil(n.toString(16).length/2)*2,'0');

// Reposition the last receipt, add empty blocks, vary all timestamps and
// change the parent. Every resulting header identifies a derived exercise.
// No transaction body, signing operation or claim of valid execution.
export function shifted(base){
  const src=structuredClone(base.parts);
  const order=[1,2,3,4,5,6,7,8,9,10,11,11,11,11,11,11,11,12,11,11];
  const blocks=new Map(),batches=new Map(),headers=[];
  const tag=hash(Buffer.from('independent local timing control'));
  let prev=tag;
  for(const [i,index] of order.entries()){
    const row=structuredClone(src.blocks.get(index)[0]);
    const fields=ordinary(row),n=i+1,when=1801000000+3*n+Math.floor(n/3);
    fields[0]=row.parentHash=prev;
    fields[8]=rlpNumber(n);row.number=hex(n);
    fields[11]=rlpNumber(when);row.timestamp=hex(when);
    fields[12]=row.extraData=marker;
    if(n>18)fields[3]=row.stateRoot=src.blocks.get(12)[0].stateRoot;
    row.hash=prev=hash(rlp(fields.map(x=>data(x))));
    blocks.set(n,[row]);headers.push(ordinary(row));
    if(src.batches.has(index)){
      const batch=structuredClone(src.batches.get(index)[0]);
      for(const item of batch){
        item.blockHash=prev;item.blockNumber=hex(n);
      }
      batches.set(n,[batch]);
    }
  }
  assert.throws(()=>trialHeaders(headers,order.length,prev),'fixed reader must remain fixed');
  return {blocks,batches,proofs:src.proofs};
}

async function stopWorker(dir,options,port,stats,style){
  stats.single=style==='single';
  const child=spawn(process.execPath,[path('range-capture.mjs'),'start',style,...options,dir,port],
    {env:{},timeout:180000,stdio:['ignore','pipe','pipe']});
  const seen=[];
  child.stdout.on('data',b=>seen.push(b));child.stderr.on('data',b=>seen.push(b));
  stats.observe=q=>{
    if(q.method==='eth_getProof'&&q.params[1].length&&stats.storage===1)child.kill('SIGKILL');
  };
  const [code,signal]=await once(child,'close');
  assert(code===null&&signal==='SIGKILL'&&!seen.length&&!existsSync(join(dir,'ordinary')));
}

function alone(mode,args,output,spelling='',refuse=false){
  mkdirSync(output,{mode:0o700});
  const p=spawnSync('python3',['-I','-B',path('range-room.py'),mode,...args,output],
    {timeout:300000,input:spelling,encoding:'utf8'});
  const privatePath=join(output,'private.json');
  if(refuse){
    assert(p.status===2&&!p.stdout&&p.stderr.startsWith('INCOMPLETE.')&&!existsSync(privatePath));
    assert(!spelling||!p.stderr.includes(spelling.trim()));
    return;
  }
  assert(p.status===0&&!p.stderr,'single archive subprocess');
  const result=JSON.parse(p.stdout);
  assert(!result.independentCustody&&!result.eligibleForWitness&&!result.initialTrustEstablished);
  assert(!spelling||!p.stdout.includes(spelling.trim()));
  return mode==='check'?result:JSON.parse(readFileSync(privatePath));
}

async function exercise(root,src,go,observer,move,cut,style){
  const parts=move?shifted(src):structuredClone(src.parts);
  const n=cut||parts.blocks.size;
  const temp=mkdtempDisposableSync(join(root,'one-'));
  try{
    const work=temp.path,h=k=>join(work,k);
    const parent=parts.blocks.get(1)[0].parentHash.slice(2);
    const round=fresh();
    put(h('origin'),Buffer.from(parent));put(h('roles'),encode(src.roles));put(h('round'),Buffer.from(round));
    const settingsArgs=[String(n),h('origin'),h('roles')];
    const config=settings(...settingsArgs),dest=h('work'),folder=join(dest,'ordinary');
    const proofReply=await produce(go,work,src,async map=>{
      const provider=map.get(src.parts.blocks.get(cut||src.end)[0].hash);
      const head=parts.blocks.get(n)[0];
      if(move)map.set(head.hash,req=>{
        const x=structuredClone(req);
        x.params[2].blockHash=src.parts.blocks.get(src.end)[0].hash;
        return provider(x);
      });
      if(cut){
        parts.proofs=[];
        for(const [address] of src.roles){
          // The local proof fixture expects a slot request. Extract only the
          // account path for the shortened control, then reverify it in both readers.
          const r=await provider({method:'eth_getProof',id:1,jsonrpc:'2.0',
            params:[address,['0x'+'00'.repeat(32)],{blockHash:head.hash,requireCanonical:true}]});
          assert(r?.result?.storageProof?.length===1,'proof request');
          parts.proofs.push({...r.result,storageProof:[]});
        }
      }
      // Different role, same local data in this control. Neither observer
      // reader has the selected name or any receipt or slot records.
      put(h('blocks'),raw([...parts.blocks].filter(([i])=>i<=n).map(([,[v]])=>v)));
      put(h('proofs'),raw(parts.proofs));
      run(['reference',...settingsArgs,h('round'),h('blocks'),h('proofs'),h('js-pin')]);
      const outside=spawnSync(observer,['reference','range',h('round'),h('roles'),h('blocks'),
        h('proofs'),h('go-pin'),h('origin'),String(n)],{timeout:60000,encoding:'utf8'});
      assert.equal(outside.status,0,'Go reference');
      assert.equal(pin(h('js-pin')),pin(h('go-pin')));
      let stopped;
      await endpoint(parts,map,(port,stats)=>{
        stopped=port;
        return stopWorker(dest,settingsArgs,port,stats,style);
      });
      return endpoint(parts,map,async(port,stats)=>{
        assert.notEqual(port,stopped);
        stats.single=style==='single';
        // A fresh operator process reopens the written files. A parent
        // running synchronous proof checks must never block its own server.
        const child=spawn(process.execPath,[path('range-capture.mjs'),'resume',style,...settingsArgs,dest,port],
          {env:{},timeout:180000,stdio:['ignore','pipe','pipe']});
        const out=[],err=[];
        child.stdout.on('data',b=>out.push(b));
        child.stderr.on('data',b=>err.push(b));
        const [code,signal]=await once(child,'close');
        assert(code===0&&!signal&&!err.length,'fresh capture process');
        const report=JSON.parse(Buffer.concat(out));
        assert(!report.selectedNameRequested&&!report.outsideReferenceChecked);
        assert.equal(stats.receipts,0,'receipt archive survives worker exit');
        return report;
      });
    });
    // All mock HTTP servers and Geth proof processes have exited.
    const reader=[...settingsArgs,h('round'),h('go-pin'),folder,h('receipt')];
    const seal=run(['seal',...reader]);
    const summary=alone('check',reader,h('check'));
    assert.deepEqual(summary,seal);
    const name=src.name==='example'?'mist':'nightjar';
    const selected=alone('one',reader,h('one'),name+'\n');
    const full=alone('all',reader,h('all'));
    assert.equal(full.accounts.length,2);
    assert.deepEqual(selected.account,full.accounts.find(x=>x.tokenId===selected.account.tokenId));
    assert.deepEqual(selected.changes,full.changes.filter(x=>x.token===selected.account.tokenId));
    assert.equal(selected.account.owner,selected.activity.holderAtView);
    assert.equal(selected.account.Credit,selected.activity.credit);
    assert.equal(selected.account.Stake,selected.activity.stake);
    assert.equal(selected.account.Direct,selected.activity.earnedDirect);
    assert.equal(selected.account.Rewards,selected.activity.rewards);
    assert.equal(selected.account.Pending,selected.activity.pending);
    const transfer=selected.changes.find(x=>x.funded&&x.writerAtPriorEpoch);
    assert(transfer&&transfer.height===(move?18:src.name==='example'?12:20));
    assert(selected.account.posts.some(x=>x.Writer===transfer.from&&x.Block<=transfer.height));
    assert.equal(seal.terminalSlots,proofReply.slots);
    alone('one',reader,h('missing'),'absent26\n',true);
    const inputs=openParts(folder),expected=pin(h('go-pin'));
    const check=(files,spec=config,p=expected)=>rebuild(files,spec,round,p);
    assert.throws(()=>check(inputs,config,fresh()));
    assert.throws(()=>check(inputs,{...config,origin:'0x'+fresh()}));
    assert.throws(()=>check(inputs,{...config,end:n+1}));
    const lose=(i)=>{
      const b=inputs.slice();b[i]=b[i].subarray(b[i].indexOf(10)+1);return b;
    };
    for(const k of [1,2,3,4])assert.throws(()=>check(lose(k)));
    for(const index of [2,4]){
      const x=inputs.slice();
      const rows=x[index].toString().trim().split('\n').map(line=>JSON.parse(line));
      if(index===2)rows[0][0].status=rows[0][0].status==='0x1'?'0x0':'0x1';
      else{
        const cell=rows[0].storageProof[0];
        cell.value=cell.value==='0x0'?'0x1':'0x0';
      }
      x[index]=raw(rows);
      assert.throws(()=>check(x));
    }
    assert.equal(summary.positiveFiveComponentTransfers,1);
    writeFileSync(h('receipt'),encode({backup:fresh()}));
    alone('one',reader,h('wrong'),name+'\n',true);
    return {sample:move?'retimed':src.name,blocks:n,receipts:seal.receiptCount,
      accounts:seal.names,posts:seal.posts,transferHeight:transfer.height,
      terminalSlots:seal.terminalSlots,restartedOnNewPort:true,receiptGroupsRefetched:0,
      outsideImplementationsAgree:true,originalWriterKept:true,oneMatchesFull:true,
      changedReceiptAndSlotRefused:true,positiveComponents:5,sourcePresentAtSelection:false,independentCustody:false,builderOutageProved:false,
      transactionReplay:false,eligibleForWitness:false};
  }finally{temp.remove()}
}

export async function check([choice,go,observer,folder]){
  assert(Object.values(networkInterfaces()).flat().every(x=>x.internal),'use isolated loopback');
  assert(['example','derived'].includes(choice)&&go&&observer&&!!folder===(choice==='derived'));
  process.umask(0o077);
  const root=mkdtempDisposableSync(join(tmpdir(),'caw-inert-'));
  const results=[];
  try{
    for(const name of choice==='example'?['example']:['first','second']){
      const src=choice==='example'?rawData(name):derivedData(name,folder);
      const test=(move,cut,style)=>exercise(root.path,src,resolve(go),resolve(observer),move,cut,style);
      if(choice==='example')results.push(await test(true,0,'block'));
      else results.push(await test(false,97,'block'));
      results.push(await test(false,0,'single'));
    }
    return results;
  }finally{root.remove()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  check(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check local practice inputs and isolated reader dependencies.');process.exitCode=2;
  });
}
