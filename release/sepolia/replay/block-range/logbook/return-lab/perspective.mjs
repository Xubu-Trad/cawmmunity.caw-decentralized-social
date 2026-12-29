// Optional cross-check with the Geth test in geth/outside. Read only the
// public, invented history. No file, name, URL or environment input.
import assert from 'node:assert/strict';
import {successive} from '../photo-example.mjs';
import {bytes,digest} from '../range-reader.mjs';
import {observation,prepare} from '../transfer-boundaries.mjs';

const heights=[11,12,15,16,17];
function sample(branch){
  const rows=heights.map(n=>successive(n,n<16?'a':branch));
  const {settings,held,seal}=rows.at(-1);
  function record({settings,held,round,reference}){
    const [,headers,,programs]=held;
    const tip=JSON.parse(headers.toString().trim().split('\n').at(-1)).hash.slice(2);
    const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
    return {settings,reference,round,tip,headers,programs,seal};
  }
  const card=observation(record(rows[0]),record(rows.at(-1)));
  const reader=prepare({card,outside:bytes(card),original:seal,retained:bytes(seal),ordinary:held});
  assert.deepEqual(reader.required,heights.slice(0,-1));
  const prior=new Map(reader.required.map((h,i)=>[h,rows[i].held[4]]));
  const receipt=reader.inventory(prior);
  const restored=reader.restore(prior,receipt,bytes(receipt));
  const {view}=restored.page(()=>'mist');
  const {name,owner,epoch,credit,stake,direct,rewards,pending}=view;
  const display={
    last:[name,owner,epoch,credit,stake,direct,rewards,pending],
    stops:view.checkpoints.map(x=>[x.height,x.owner,x.epoch,x.credit,x.stake,x.direct,x.rewards,x.pending,x.posts]),
    posts:view.posts.map(x=>[x.id,x.originalWriter,x.writerPeriod,x.currentHolder,x.currentPeriod,x.body,x.photo]),
    payments:view.actions.filter(x=>x.recipient!==null).map(x=>[
      x.kind,x.height,x.post,x.recipient,x.recipientAtAction,x.recipientEpoch,x.recipientNow,x.charge,x.direct,x.pool
    ])
  };
  const file=b=>b.toString('base64');
  return {roles:settings.roles,chain:file(held[0]),headers:file(held[1]),receipts:file(held[2]),
    programs:file(held[3]),stops:rows.map(r=>file(r.held[4])),display};
}

assert.equal(process.argv.length,2);
for(const branch of ['a','b'])process.stdout.write(JSON.stringify(sample(branch))+'\n');
