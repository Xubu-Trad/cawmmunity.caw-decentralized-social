// These checks use fresh fictional inputs only. No observer identities,
// archive input, wallets, live sockets or recorded outage are involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {executeTrial} from './local-history.mjs';
import {agreement,command} from './local-session.mjs';
import {prepareSource,witnessPoint} from './local-points.mjs';
import {contribute,inputs,candidates,programs} from './local-choices.mjs';
import {storedWindow} from '../../release/sepolia/replay/block-range/logbook/stored-source.mjs';
import {recoverRange} from '../../release/sepolia/replay/block-range/logbook/recover.mjs';
import {observation,prepare} from '../../release/sepolia/replay/block-range/logbook/transfer-boundaries.mjs';
import {bytes,encode,anchor,walk,rebuild} from '../../release/sepolia/replay/block-range/logbook/range-reader.mjs';
import {collectRange} from '../../release/sepolia/replay/block-range/logbook/acquire.mjs';

const build=readFileSync(process.argv[2]);
const token=()=>randomBytes(32).toString('hex');
const ticket=(a,b,id=null)=>[contribute('source',a,id),contribute('observer',b,id)];
const [A,B]=ticket('like','recaw');

test('exact compiler rows only',()=>{
  assert.equal(programs(build).length,4);
  const rows=JSON.parse(build);
  for(let i=0;i<4;i++){
    const v=structuredClone(rows);
    v[i][1]='00'+v[i][1];
    assert.throws(()=>programs(encode(v)));
  }
  assert.throws(()=>programs(encode(rows.reverse())));
  assert.throws(()=>programs(Buffer.alloc(262145)));
});
test('two distinct roles and separate contributions at each step',()=>{
  assert.throws(()=>inputs(B,A));
  const c=JSON.parse(B);c[4]=JSON.parse(A)[4];
  assert.throws(()=>inputs(A,encode(c)));
  const h=token();
  const [x,y]=ticket('like','like',h);
  assert.throws(()=>inputs(A,B,[token(),x,y]));
  assert.throws(()=>inputs(A,B,[h,x,B]));
  assert.throws(()=>inputs(A,B,[h,y,x]));
  const replay=JSON.parse(x);replay[4]=JSON.parse(A)[4];
  assert.throws(()=>inputs(A,B,[h,encode(replay),y]));
  assert.throws(()=>inputs(A,B,[h,x,y,A]));
  assert.throws(()=>contribute('holder','like'));
  assert.throws(()=>contribute('source','custom'));
});
test('reject noncanonical and excessive tickets before execution',()=>{
  for(const raw of [encode({}),Buffer.alloc(280),Buffer.from([255]),Buffer.concat([A,Buffer.from('\n')])])
    assert.throws(()=>inputs(raw,B));
  for(const [index,value] of [[0,'unknown'],[1,'observer'],[2,'old'],[3,'withdraw'],[4,'0'.repeat(64)]]){
    const v=JSON.parse(A);v[index]=value;
    assert.throws(()=>inputs(encode(v),B));
  }
});
test('no path overlap, unknown roles, missing observer evidence or extra arguments',()=>{
  const paths=Array.from({length:10},(_,i)=>resolve('trial-'+i));
  assert.equal(command(['last','observer',...paths]).op,'last');
  assert.equal(command(['last','source',...paths.slice(0,8)]).role,'source');
  assert.throws(()=>command(['last','observer',...paths.slice(0,8)]));
  assert.throws(()=>command(['last','source',...paths]));
  assert.throws(()=>command(['draw','source','like','relative']));
  assert.throws(()=>command(['first','source',...paths.slice(0,3),paths[0]]));
  assert.throws(()=>command(['first','observer',...paths.slice(0,3),resolve(paths[0],'nested')]));
  assert.throws(()=>command(['first','holder',...paths.slice(0,4)]));
  assert.throws(()=>command(['serve','source',...paths]));
});
test('changed inputs cannot reproduce a pinned earlier point or an agreed end',async()=>{
  const a=await executeTrial(build,A,B);
  const f=await witnessPoint(a);
  const earlier=agreement(a);
  const extra=[earlier,...ticket('like','like',earlier)];
  await assert.rejects(executeTrial(build,A,contribute('observer','recaw'),extra),/earlier history/);
  const b=await executeTrial(build,A,B,extra);
  const second=await executeTrial(build,A,B,[earlier,...ticket('like','like',earlier)]);
  assert.equal(b.earlier,second.earlier);
  assert.notEqual(agreement(b),agreement(second));
  await assert.rejects(witnessPoint(b));
  await assert.rejects(witnessPoint(b,{...f,tip:token()}));
  await assert.rejects(prepareSource(a));
  await assert.rejects(a.rpc('eth_getProof',[a.opts.roles[0][0],[], '0x1e']));
  await assert.rejects(a.rpc('eth_getBalance',['0x0']));
});
export async function hold(view,early,late,labels){
  const card=observation(early,late),opts=late.settings;
  const asked=[];
  const rpc=async(method,params)=>{
    const raw=Buffer.from(JSON.stringify({jsonrpc:'2.0',id:1,method,params}));
    asked.push(raw.toString());
    return JSON.parse(view.lookup(raw)).result;
  };
  const {files}=await collectRange([rpc],{...opts,tip:'0x'+late.tip});
  const history=recoverRange(files,anchor(opts,files[0],files[2]));
  async function keep(state){
    const rows=[];
    for(let i=0;i<3;i++){
      const q=walk(state,rows);
      if(q.complete)return Buffer.concat(rows.map(encode));
      for(const req of q.ask)rows.push(await rpc(req.method,req.params));
    }
    assert.fail('missing path');
  }
  const ordinary=[encode(await rpc('eth_chainId',[])),...files,await keep(history)];
  const original=encode(rebuild(ordinary,opts,late.round,late.reference).receipt);
  const record={card,outside:bytes(card),ordinary,original,retained:bytes(original)};
  const plan=prepare(record),held=new Map();
  for(const n of plan.required)held.set(n,await keep(plan.state(n)));
  const inventory=plan.inventory(held);
  assert.ok(!asked.some(x=>labels.some(n=>x.includes(n))));
  assert.equal(asked.some(x=>/getBalance|getStorageAt|getTransactionByHash/.test(x)),false);
  return {record,held,inventory,pin:bytes(inventory),asked};
}
const reopen=({record,held,inventory,pin})=>prepare(record).restore(held,inventory,pin);

for(const pair of [['like','recaw'],['recaw','like']]){
  test('two independent calculations of a '+pair.join('/')+' trial and two local returns',async()=>{
    const c=ticket(...pair),before=await executeTrial(build,...c),start=agreement(before);
    const first=await witnessPoint(before);
    const ext=[start,...ticket(pair[1],pair[0],start)];
    let source=await executeTrial(build,...c,ext);
    const observer=await executeTrial(build,...c,ext);
    assert.equal(agreement(observer),agreement(source));
    assert.equal(agreement(source)===start,false);
    const after=await witnessPoint(observer,first);
    const opts=source.opts;
    assert.equal(after.tip,opts.tip.slice(2));
    const {ordinary,extra}=await prepareSource(source);
    source=null;
    await assert.rejects(storedWindow({...opts,paired:false},ordinary,extra));
    let view=await storedWindow(opts,ordinary,extra);
    assert.equal(view.summary.unsignedRehearsal,true);
    assert.equal(view.summary.signedTransactionHistoryProved,false);
    assert.equal(view.summary.liveForwarding,false);
    assert.equal(view.summary.eligibleForWitness,false);
    for(const b of [...ordinary,...extra.values()])b.fill(0);
    const labels=candidates(inputs(...c).id);
    const one=await hold(view,first,after,labels),two=await hold(view,first,after,labels);
    view=null;
    assert.deepEqual(one.asked,two.asked);
    const x=reopen(one),y=reopen(two),nonce=token();
    assert.equal(x.compare(nonce),y.compare(nonce));
    assert.notEqual(x.compare(token()),x.compare(nonce));
    assert.equal(x.summary.posts,4);
    assert.equal(x.summary.receipts,30);
    assert.equal(x.summary.names,2);
    assert.equal(x.summary.fundedWriterTransfers,3);
    assert.ok(x.summary.positiveFiveComponentTransfers>=1);
    assert.deepEqual(x.summary.heights,[20,21,23,24,27,28,30]);
    assert.deepEqual(x.summary.checkedSlots,[37,37,40,40,40,40,43]);
    for(const k of ['originAuthenticated','independentCustody','preOutageCustodyProved',
      'builderOutageProved','transactionAssociation','signingEnabled','publicFinality','release'])
      assert.equal(x.summary[k],false);
    const readings=labels.map(label=>{
      const a=x.page(()=>label),b=y.page(()=>label);
      assert.ok(encode(a).equals(encode(b)));
      assert.equal(a.view.linked,false);
      assert.equal(a.view.reverted,1);
      return a.view;
    });
    const v=readings.find(v=>v.epoch==='3');
    const original=v.posts.find(p=>p.height===17);
    const reaction=v.actions.find(t=>t.height===22);
    assert.equal(new Set([original.originalWriter,reaction.recipientAtAction,v.owner]).size,3);
    assert.equal(original.currentHolder,v.owner);
    assert.equal(reaction.recipientNow,v.owner);
    for(const reading of readings){
      assert.ok(reading.actions.every(e=>e.network===null));
      for(const change of reading.changes){
        const a=reading.checkpoints.find(c=>c.height===change.height-1);
        const b=reading.checkpoints.find(c=>c.height===change.height);
        assert.notEqual(a.owner,b.owner);
        for(const k of ['credit','stake','direct','rewards','pending'])assert.equal(a[k],b[k]);
      }
    }
    assert.throws(()=>reopen({...one,record:{...one.record,outside:token()}}));
    assert.throws(()=>reopen({...one,record:{...one.record,retained:token()}}));
    assert.throws(()=>reopen({...one,pin:token()}));
    two.held.set(20,two.held.get(21));
    assert.throws(()=>reopen(two));
    two.held.delete(20);
    assert.throws(()=>reopen(two));
    assert.equal(reopen(one).compare(nonce),x.compare(nonce));
  });
}
