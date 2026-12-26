import test from 'node:test';
import assert from 'node:assert/strict';
import {successive} from './photo-example.mjs';
import {encode,rebuild} from './range-reader.mjs';
import {project} from './reading-model.mjs';
import {render,dated} from './reading.mjs';
import {reader} from './reading-control.mjs';

const base=successive(17);
const {held,settings,round,reference,seal}=base;
const restored=rebuild(held,settings,round,reference);
const open=(name)=>project(restored.book,restored.byName(name),settings.binding);
const original=open('mist');
const v=dated(original,restored.blockTimes);

test('display time is anchored to the block and does not enter the receipt or stored spelling',()=>{
  assert.deepEqual(encode(restored.receipt),seal);
  assert.equal(original.blockTimes,undefined);
  for(const item of [...v.posts,...v.actions,...v.changes]){
    assert.equal(new Map(v.blockTimes).get(item.height),String(1900000000+item.height));
  }
  const rows=v.blockTimes.map(r=>r[0]);
  assert.equal(new Set(rows).size,rows.length);
  assert.equal(rows.at(-1),17);
  const html=render(original,restored.blockTimes).toString();
  const body=JSON.parse(Buffer.from(/<template id="view">([^<]+)<\/template>/.exec(html)[1],'base64'));
  assert.deepEqual(body,v);
  assert.doesNotMatch(html,/mist|fern|eval\(|innerHTML|localStorage|sessionStorage|https?:\/\/|document\.cookie|WebSocket/i);
  assert.match(html,/connect-src 'none'/);
  assert.match(html,/script-src 'sha256-/);
  for(const bad of [restored.blockTimes.slice(1),restored.blockTimes.slice().reverse(),
    restored.blockTimes.with(4,restored.blockTimes[3]),restored.blockTimes.with(0,'0'),
    restored.blockTimes.with(-1,String(1n<<64n)),restored.blockTimes.with(5,'1e10')]){
    assert.throws(()=>dated(original,bad));
  }
  assert.throws(()=>dated({...original,actions:[{height:18}]},restored.blockTimes));
});

test('only a local match reveals the selected name and a hidden page clears it',()=>{
  reader(v,(by,click,search,events)=>{
    assert.match(by('list').textContent,/UTC|GMT/);
    const name=s=>{by('local-spelling').value=s;click('check-name')};
    for(const wrong of ['fern','Mist','@mist','mist ','ｍｉｓｔ','mist\n','<a>','x'.repeat(65)]){
      name(wrong);
      assert.match(by('local-result').textContent,/No match/);
      assert.equal(by('local-spelling').value,'');
      assert.doesNotMatch(by('list').textContent,/@mist/);
    }
    name('mist');assert.match(by('list').textContent,/@mist/);
    assert.match(by('local-result').textContent,/@mist/);
    assert.match(by('record').textContent,/Address 3/);
    assert.doesNotMatch(by('record').textContent+by('list').textContent,/Address undefined/);
    click('zone');assert.match(by('zone').textContent,/UTC/);
    assert.match(by('list').textContent,/@mist/);
    click('locale');assert.match(by('record').textContent,/このIDと一致/);
    click('actions');assert.match(by('list').textContent,/実行時の受取人/);
    const action=v.actions.find(x=>x.kind==='recaw');
    const post=v.posts.find(x=>x.id===action.post);
    for(const value of [post.originalWriter,action.recipientAtAction,action.recipientNow])
      assert.ok(by('list').textContent.includes(value));
    click('changes');assert.match(by('list').textContent,/保有期/);
    click('posts');click('forget-name');
    assert.doesNotMatch(by('list').textContent,/@mist/);
    assert.equal(by('local-spelling').value,'');
    name('mist');events.pagehide();
    assert.doesNotMatch(by('record').textContent+' '+by('list').textContent,/@mist/);
  });
});

test('a previous address can return without becoming the writer in another ownership period',()=>{
  // Counterfactual display example only, never included in a signed history.
  const changes=v.changes.map(x=>({...x}));
  const writer=changes.at(-1).from;
  changes[0].to=writer;
  reader({...v,owner:writer,changes},(by,click)=>{
    click('changes');
    assert.match(by('list').textContent,/previous address returns/);
    for(const n of [1,2,3])assert.ok(by('list').textContent.includes('Period '+n));
    click('locale');assert.match(by('list').textContent,/以前のアドレス/);
  });
});

test('do not attach an alias to a different author or suppress an unavailable reference',()=>{
  const other=dated(open('fern'),restored.blockTimes);
  reader(other,(by,click,find)=>{
    by('local-spelling').value='fern';click('check-name');
    for(const post of other.posts){
      const text=by('card-'+post.sequence).textContent;
      assert.equal(text.includes('@fern'),post.name===other.name);
    }
    assert.match(by('list').textContent,/Reply link unchecked/);
    find('caw1/missing');
    assert.doesNotMatch(by('list').textContent,/@fern/);
    find('');
    assert.match(by('list').textContent,/Reply link unchecked/);
  });
});
