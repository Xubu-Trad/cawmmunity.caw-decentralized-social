// Run with a private loopback and previously built, local test helpers.
// The two RPC processes never have a complete set of headers at the same
// time. The JSON controls and operator are shared, including the Go helper.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,mkdtempDisposableSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir,networkInterfaces} from 'node:os';
import {shifted} from './range-check.mjs';
import {rawData,derivedData,produce,endpoint} from './custody-archive-fixture.mjs';
import {capture} from './range-capture.mjs';
import {run,pin,put,encode,openParts,bytes} from './range-reader.mjs';
import {extend} from './extend-range.mjs';

const here=f=>fileURLToPath(new URL(f,import.meta.url));
const random=()=>randomBytes(32).toString('hex');
const stream=list=>Buffer.concat(list.map(encode));
const records=(parts,from,to)=>{
  const slice=m=>new Map([...m].filter(([h])=>from<=h&&h<=to));
  return {blocks:slice(parts.blocks),batches:slice(parts.batches),proofs:parts.proofs};
};
const call=(dir,mode,base,name='')=>{
  mkdirSync(dir,{mode:0o700});
  const child=spawnSync('python3',['-I','-B',here('range-room.py'),mode,...base,dir],{
    input:name,encoding:'utf8',timeout:300000});
  assert(child.status===0&&!child.signal&&!child.stderr,'offline reader');
  if(name)assert(!child.stdout.includes(name.trim()));
  const report=JSON.parse(child.stdout);
  assert(!report.independentCustody&&!report.selectedNameRequested&&!report.transactionReplay);
  if(mode==='page')return readFileSync(join(dir,'private.html'));
  return JSON.parse(readFileSync(join(dir,'private.json')));
};
let stage='inputs';

async function exercise(src,ordinary,outside,move,style){
  const temp=mkdtempDisposableSync(join(tmpdir(),'held-extension-'));
  try{
    const h=k=>join(temp.path,k);
    const parts=move?shifted(src):src.parts;
    const cut=src.points[0],last=parts.blocks.size;
    const early=records(parts,1,cut),late=records(parts,cut+1,last);
    assert(!late.blocks.has(cut)&&!late.batches.has(1));
    const parent=h('parent'),roles=h('roles');
    put(parent,Buffer.from(parts.blocks.get(1)[0].parentHash.slice(2)));
    put(roles,encode(src.roles));
    const make=(end,proofs,which)=>{
      const round=h(which+'-round'),reference=h(which+'-outside'),headers=h(which+'-headers');
      const js=h(which+'-js'),programs=h(which+'-proofs');
      put(round,Buffer.from(random()));
      put(headers,stream([...parts.blocks].filter(([n])=>n<=end).map(([,b])=>b[0])));
      put(programs,stream(proofs));
      run(['reference',String(end),parent,roles,round,headers,programs,js]);
      const go=spawnSync(outside,['reference','range',round,roles,headers,programs,reference,parent,String(end)],
        {timeout:60000,encoding:'utf8'});
      assert.equal(go.status,0,'outside check');assert.equal(pin(js),pin(reference));
      return [String(end),round,reference];
    };
    stage='earlier independent algorithms';
    const previous=await produce(ordinary,temp.path,src,async map=>{
      const before=early.blocks.get(cut)[0],proofs=[];
      const original=src.parts.blocks.get(cut)[0].hash;
      const old=map.get(original);
      const rpc=request=>{
        const q=structuredClone(request);q.params[2].blockHash=original;
        return old(q);
      };
      for(const [address] of src.roles){
        const r=await rpc({method:'eth_getProof',id:1,jsonrpc:'2.0',
          params:[address,['0x'+'00'.repeat(32)],{blockHash:before.hash,requireCanonical:true}]});
        assert.equal(r.result.storageProof.length,1);
        proofs.push({...r.result,storageProof:[]});
      }
      early.proofs=proofs;
      const [n,round,ref]=make(cut,proofs,'prior');
      stage='earlier capture';
      await endpoint(early,new Map([[before.hash,rpc]]),async(port,s)=>{
        const a=await capture(['start','block',n,parent,roles,h('old'),port]);
        assert.equal(s.refused,0);assert.equal(a.blocks,cut);
      });
      return [n,parent,roles,round,ref,h('old/ordinary'),h('old-seal')];
    });
    stage='cold prefix seal';
    const first=run(['seal',...previous]);
    const saved=openParts(previous[5]).map(bytes);
    const next=make(last,late.proofs,'later');
    const args=[...previous,...next,h('new')];
    const offline=()=>extend(['compare','offline',...args]);
    const tail=(how,port,a=args)=>[how,style,...a,port];
    put(h('wrong'),Buffer.from(random()));
    const changed=(i)=>args.with(i,h('wrong'));
    let stopped='',reads=0;
    const seen=new Set();
    const monitor=stats=>q=>{
      const [id,slots,point]=q.params;
      if(q.method==='eth_getBlockByNumber'||q.method==='eth_getBlockReceipts'){
        if(Number(id)<=cut)reads++;
      }else if(q.method==='eth_getProof'){
        if(slots.length)assert.equal(point.blockHash,late.blocks.get(last)[0].hash);
        else assert.equal(Number(point),last);
      }
      if(q.method==='eth_getTransactionReceipt'||q.method==='eth_getBlockReceipts'){
        const tag=q.method+id;assert(!seen.has(tag));seen.add(tag);
      }
    };
    stage='replacement without earlier rows';
    const resumed=await produce(ordinary,temp.path,src,async map=>{
      const lastHash=late.blocks.get(last)[0].hash,source=src.parts.blocks.get(src.end)[0].hash;
      const provider=map.get(source);
      const proofs=new Map([[lastHash,request=>{
        const q=structuredClone(request);q.params[2].blockHash=source;
        return provider(q);
      }]]);
      await endpoint(late,proofs,async(port,stats)=>{
        stats.single=style==='single';stats.observe=monitor(stats);
        for(const i of [3,4,6])await assert.rejects(extend(tail('start',port,changed(i))));
        assert.equal(stats.count,0,'invalid prior made an outside request');
        await assert.rejects(extend(tail('start',port,changed(9))),/later outside pin/);
        assert.equal(stats.receipts+stats.storage,0);
        assert(!existsSync(h('new')));
        stage='forced termination';
        stopped=port;
        const proc=spawn(process.execPath,[here('extend-range.mjs'),...tail('start',port)],
          {env:{},stdio:['ignore','pipe','pipe'],timeout:300000});
        const traces=[];
        proc.stdout.on('data',b=>traces.push(b));
        proc.stderr.on('data',b=>traces.push(b));
        stats.observe=q=>{
          monitor(stats)(q);
          if(q.method==='eth_getProof'&&q.params[1].length)proc.kill('SIGKILL');
        };
        const [code,signal]=await once(proc,'close');
        assert(code===null&&signal==='SIGKILL'&&!traces.length);
        assert(!existsSync(h('new/ordinary')));
      });
      stage='reopen and resume';
      return endpoint(late,proofs,async(port,stats)=>{
        assert.notEqual(port,stopped);
        stats.single=style==='single';stats.observe=monitor(stats);
        const out=await extend(tail('resume',port));
        assert.equal(stats.refused,0);assert.equal(stats.receipts,0);
        return out;
      });
    });
    stage='offline independent checks';
    assert.equal(reads,0);assert(seen.size>0);
    assert.deepEqual(await offline(),resumed);
    assert.deepEqual(openParts(previous[5]).map(bytes),saved);
    assert.equal(resumed.blocks,last);assert(resumed.receiptCount>first.receiptCount);
    assert.deepEqual(resumed.checkedStorageHeights,[cut,last]);
    assert.equal(resumed.fundedTransfersByEarlierAuthors,src.name==='example'?1:0);
    const [n,round,ref]=next,newer=[n,parent,roles,round,ref,h('new/ordinary'),h('new-seal')];
    const full=run(['seal',...newer]);
    assert.equal(full.positiveFiveComponentTransfers,1);
    const name=(src.name==='example'?'mist':'nightjar')+'\n';
    const all=call(h('all'),'all',newer);
    const chosen=call(h('one'),'one',newer,name);
    assert.deepEqual(all.accounts.filter(x=>x.tokenId===chosen.account.tokenId),[chosen.account]);
    assert.equal(chosen.activity.holderAtView,chosen.account.owner);
    const transfer=chosen.changes.find(x=>x.funded&&x.writerAtPriorEpoch);
    assert(transfer&&chosen.account.posts.some(x=>x.Writer===transfer.from));
    stage='loss and restoration';
    for(const file of [previous[6],h('old/ordinary/slots.ndjson'),h('new/ordinary/blocks.ndjson'),
      h('new/ordinary/receipts.ndjson'),h('new/ordinary/slots.ndjson')]){
      const raw=readFileSync(file);
      try{
        writeFileSync(file,raw.subarray(0,Math.min(10,raw.length-1)));
        await assert.rejects(offline());
      }finally{writeFileSync(file,raw)}
    }
    assert.deepEqual(await offline(),resumed);
    const page=call(h('page'),'page',newer,name);
    assert(page.length>1000);
    return {profile:move?'retimed':src.name,proofHeights:[cut,last],
      headersHeld:cut,headersAdded:last-cut,receiptsHeld:first.receiptCount,
      receiptsAdded:resumed.addedReceipts,transfer:transfer.height,
      transferAfterOldStorage:transfer.height>cut,style,oldRowsRequested:reads,
      staleOrWrongInputsRefused:4,interruptedDuringStorage:true,receiptGroupsRefetched:0,
      storageAndHistoryLossesRefused:5,afterRepairMatched:true,selectedMatchesFull:true,
      offlinePage:true,sourcePresentAtSelection:false,operators:1,rebooted:false,
      independentCustody:false,authenticatedPins:false,witnessedOutage:false,
      executionReplay:false,signingEnabled:false,release:false};
  }finally{temp.remove()}
}

export async function drill([kind,a,b,folder,...rest]){
  assert(process.platform==='linux'&&!rest.length&&a&&b&&
    Object.values(networkInterfaces()).flat().every(x=>x.internal));
  process.umask(0o077);
  const run=(data,moved,style)=>exercise(data,resolve(a),resolve(b),moved,style);
  if(kind==='example'&&!folder)return [
    await run(rawData('example'),false,'single'),await run(rawData('example'),true,'block')];
  assert(kind==='derived'&&folder);
  return [await run(derivedData('first',folder),false,'block'),await run(derivedData('second',folder),false,'single')];
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  drill(process.argv.slice(2)).then(rows=>console.log(JSON.stringify(rows,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check isolated exercise at '+stage+'.');process.exitCode=2;
  });
