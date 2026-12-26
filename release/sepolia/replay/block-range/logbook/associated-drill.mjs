// Private test driver only. Same operator, different synthetic histories.
// Pair the original signed packets with the *marked* execution controls.
// The changed header identities must never match the original block stream.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn,spawnSync,execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,existsSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {derivedData} from './custody-archive-fixture.mjs';
import {localArchive} from '../collect.mjs';
import {exercise} from './range-drill.mjs';
import {decoded,link} from './associated-reader.mjs';
import {captureBodies} from './body-capture.mjs';
import {openParts,put,bytes,one,encode} from './range-reader.mjs';

const room=fileURLToPath(new URL('range-room.py',import.meta.url));
const q=n=>'0x'+n.toString(16);
const json=p=>JSON.parse(one(p,1<<20));
let stage='input';
export async function blocks(server,raw,job){
  const child=spawn(server,['blocks'],{env:{GOMAXPROCS:'2'},stdio:['pipe','pipe','pipe'],timeout:150000});
  const done=once(child,'close');
  child.stdin.on('error',()=>{});child.stderr.resume();
  child.stdin.end(raw);
  try{
    const [line]=await Promise.race([once(child.stdout,'data'),done.then(()=>{throw Error('block server')})]);
    const origin=line.toString().trim(),rpc=localArchive(origin);
    const stop=async()=>{
      if(!child.killed)child.kill();
      await done;
      await assert.rejects(rpc('eth_chainId',[]));
    };
    return await job(rpc,stop,origin);
  }finally{
    if(!child.killed)child.kill();
    await done;
  }
}

function control(sample,original,inspect,format,n){
  const opened=decoded(inspect,original);
  const blocks=opened.slice(0,n).map((item,i)=>{
    const header=sample.parts.blocks.get(i+1)[0];
    assert(header.transactionsRoot===item.Root&&header.receiptsRoot===item.ReceiptRoot&&
      header.hash!==item.Block);
    return {header,entries:item.Packets.map(x=>({raw:x.Raw}))};
  });
  return execFileSync(format,['blocks'],{input:JSON.stringify({blocks}),env:{GOMAXPROCS:'2'},timeout:30000,
    maxBuffer:8<<20,stdio:['pipe','pipe','pipe']});
}

function isolated(mode,files,output,side,refuse=false){
  mkdirSync(output,{mode:0o700});
  const r=spawnSync('python3',['-I','-B',room,'linked-'+mode,...files,output,...side],
    {timeout:300000,encoding:'utf8',env:{PATH:process.env.PATH},input:mode==='one'?'nightjar\n':''});
  if(refuse){
    assert(r.status===2&&!r.stdout&&r.stderr.startsWith('INCOMPLETE.')&&
      !r.stderr.includes('nightjar')&&!existsSync(join(output,'private.json'))&&
      !existsSync(join(output,'receipt')),'closed on damage');
    return;
  }
  assert(r.status===0&&!r.stderr&&!/nightjar|[0-9a-f]{40}/.test(r.stdout),'linked room');
  const result=JSON.parse(r.stdout);
  assert(result.scope==='DERIVED_PRACTICE_ONLY'&&result.transactionAssociation===true&&
    result.signaturesChecked===result.receiptCount&&!result.transactionReplay&&!result.independentCustody);
  return result;
}

export async function linked(sample,raw,bin,extra){
  const {format,inspect,serve,decode}=bin;
  stage='marked block conversion';
  const marked=control(sample,raw,inspect,format,sample.end);
  const checked=decoded(inspect,marked);
  const held=[null,...sample.raw.slice(0,2)];
  assert.throws(()=>link(held,sample.end,decoded(inspect,raw)));
  assert.throws(()=>decoded(inspect,marked.subarray(0,-1)));
  assert.throws(()=>decoded(inspect,Buffer.concat([marked,marked])));
  const rows=link(held,sample.end,checked);
  for(const breakIt of [
    x=>x.pop(),x=>x.splice(80,1),x=>x[0].Packets.pop(),
    x=>x[0].Packets[0].Raw+='00',x=>x[0].Packets[0].Type=0,
    x=>x[0].Packets[0].Nonce='01',x=>x[0].Packets[0].Hash=x[1].Packets[0].Hash,
    x=>x[0].Packets[0].Gas='0',x=>x[0].Packets[0].FeeCap='0'
  ]){
    const altered=structuredClone(checked);breakIt(altered);
    assert.throws(()=>link(held,sample.end,altered));
  }
  const withChange=(i,edit)=>{
    const copy=held.slice();
    const list=copy[i].toString().trim().split('\n').map(s=>JSON.parse(s));
    edit(list);copy[i]=Buffer.concat(list.map(encode));return copy;
  };
  const broken=[
    withChange(1,a=>a.find(x=>x.transactions.length).transactions.push(rows[0].hash)),
    withChange(1,a=>a.find(x=>x.transactions.length).transactions[0]='0x'+'00'.repeat(32)),
    withChange(2,a=>a.pop()),withChange(2,a=>a[0][0].from='0x'+'ff'.repeat(20)),
    withChange(2,a=>a[0][0].gasUsed='0x1'),
    withChange(2,a=>a[0][0].transactionHash='0x'+'00'.repeat(32)),
    withChange(2,a=>a.find(x=>x[0].logs.length)[0].logs[0].transactionHash='0x'+'ff'.repeat(32))
  ];
  for(const parts of broken)assert.throws(()=>link(parts,sample.end,checked));
  const n=String(sample.end);
  const reused=[];
  const hooks={
    async before(h,d,args){
      const work=h(d,'bodies');
      stage='interrupted numbered blocks '+d;
      const old=await blocks(serve,marked,async(rpc,stop,port)=>{
        let stopped=false;
        await assert.rejects(captureBodies('start',n,work,decode,async(method,params)=>{
          if(method==='eth_getBlockByNumber'&&params[0]===q(16)){
            stopped=true;await stop();
          }
          return rpc(method,params);
        }));
        assert(stopped&&existsSync(h(d,'bodies','group-1'))&&!existsSync(h(d,'bodies','blocks.rlp')));
        return port;
      });
      stage='replacement block source '+d;
      const saved=await blocks(serve,marked,async(rpc,stop,port)=>{
        assert.notEqual(port,old);
        return captureBodies('resume',n,work,decode,async(method,args)=>{
          if(method==='eth_getBlockByNumber')assert(args[1]===true&&Number(args[0])>8);
          else assert(method==='eth_chainId'&&!args.length);
          return rpc(method,args);
        });
      });
      assert.equal(saved.blocksReused,8);
      assert(!saved.receiptAssociationChecked&&!saved.selectedNameRequested);
      reused.push(saved.blocksReused);
      const path=h(d,'bodies','blocks.rlp');
      assert(one(path,8<<20).equals(marked));
      put(h(d,'built.pin'),Buffer.from(bytes(readFileSync(inspect))));
      const side=[path,inspect,h(d,'built.pin')];
      stage='isolated linked seal '+d;
      isolated('seal',[...args,'-'],h(d,'sealed'),side);
      const receipt=h(d,'sealed','receipt');
      assert.equal(json(receipt).schema,'caw/linked-range-receipt/1');
      stage='witness '+d;
      return [receipt,...side];
    },
    async after(h,inputs,more){
      stage='private result checks';
      const all=json(h('a','station','complete','private.json'));
      const selected=json(h('b','station','selected','private.json'));
      assert.deepEqual(all.network,rows);
      assert(all.changes.every(t=>t.network.ok&&t.network.index===t.index&&t.height===t.network.height));
      assert(all.events.every(e=>e.network.ok&&e.network.block===e.blockHash&&e.receiptIndex===e.network.index));
      const tags=new Set(all.network.map(e=>e.hash));
      const events=[...selected.activity.incoming,...selected.activity.outgoing];
      assert(events.length>0&&events.every(e=>tags.has(e.network.hash)));
      assert(all.report.networkPayers>1);
      const [seal,...side]=more.b,receiver=[...inputs('b'),seal];
      const bad=(s,file)=>isolated('one',receiver,h('b',file),s,true);
      put(h('b','wrong.pin'),Buffer.from('11'.repeat(32)));
      put(h('b','wrong.rlp'),raw);
      bad(side.with(2,h('b','wrong.pin')),'no-build');
      bad(side.with(0,h('b','wrong.rlp')),'wrong-history');
      const held=openParts(inputs('b')[5]);
      const file=h('b','source','ordinary','receipts.ndjson');
      writeFileSync(file,held[2].subarray(held[2].indexOf(10)+1));
      bad(side,'missing-receipt');
      writeFileSync(file,held[2]);
      const result=extra?await extra(h,all,selected,inputs,more):{};
      return {bodyGroupsResumed:reused.length,bodyRowsReused:reused,checkedSignatures:rows.length,
        payers:all.report.networkPayers,failedReceipts:all.report.reverted,
        chargedFailedReceipts:rows.filter(p=>!p.ok&&BigInt(p.networkChargeWei)>0n).length,
        differentActorAndPayer:all.events.filter(e=>e.actorHolder!==e.network.networkPayer).length,
        receiptsAndTransactionsMatched:true,damagedBodyRejected:true,misleadingLabelsRejected:true,
        changedInspectorRefused:true,originalBodyAgainstDerivedRefused:true,
        incompleteSelectionRefused:true,selectedActivityLinked:true,...result};
    }
  };
  return exercise(sample,bin.ordinary,bin.observer,hooks);
}

export async function runLinked([directory,folder,first,second,ordinary,observer,...rest],extra){
  assert(!rest.length&&observer&&Object.values(networkInterfaces()).flat().every(i=>i.internal));
  process.umask(0o077);
  const bin={ordinary:resolve(ordinary),observer:resolve(observer)};
  for(const name of ['format','inspect','serve','decode'])bin[name]=resolve(directory,name);
  const results=[];
  for(const [i,x] of [first,second].entries()){
    const sample=derivedData(i?'second':'first',folder);
    const result=await linked(sample,one(resolve(x),8<<20),bin,extra);
    results.push(result);
  }
  return results;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  runLinked(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check local controls at '+stage+'.');process.exitCode=2;
  });
