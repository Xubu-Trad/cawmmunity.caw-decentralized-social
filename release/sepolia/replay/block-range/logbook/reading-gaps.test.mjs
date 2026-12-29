// In-memory interaction check for the two disposable example pages.
// Use reading-browser.py separately for layout or browser claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pieces} from './segment-control.mjs';
import {encode,bytes} from './range-reader.mjs';
import {retainIntervals,reopenIntervals} from './segments.mjs';
import {reader} from './reading-control.mjs';

// These checks cover presentation only. The actual pages are regenerated
// by the segment reader and exercised in both browsers.
const lots=pieces(),latest=lots.at(-1).reference;
const receipt=encode(retainIntervals(lots,latest).record);
const opened=reopenIntervals(lots,latest,receipt,bytes(receipt));

test('batch check requires exact program, block and post with no partial success or HTML',()=>{
  const page=opened.page('mist');
  const valid=page.posts[0].bookmark;
  const other=[1,2,3].map(i=>valid.split('/').map((v,k)=>
    i===k?v.slice(0,-1)+(v.endsWith('0')?'1':'0'):v).join('/'));
  reader(page,(by,click,find)=>{
    const read=()=>by('checked-links').textContent;
    const run=v=>{
      by('saved-links').value=v;click('compare-links');
      assert.equal(by('saved-links').value,'');
      assert(!by('coverage').textContent.includes('caw1/'));
      return read();
    };
    find('not in this view');
    assert.match(run([valid,...other,valid].join('\r\n')),/1 of 4 unique references matched · no match on lines 2, 3, 4/);
    assert.equal(by('list').children.length,1);
    assert.match(run(Array(32).fill(valid).join('\n')),/1 of 1 unique/);
    for(const bad of ['',valid+'\n\n'+valid,valid+'\n<script>',valid+'\nhttps://example.invalid',
      valid.toUpperCase(),valid+'/',valid+'\0',Array(33).fill(valid).join('\n'),valid.padEnd(6656)]){
      assert.match(run(bad),/No lines checked/);
      assert(!by('coverage').textContent.includes('<script>'));
    }
    run(valid);click('clear-links');assert.equal(read(),'');
    assert(by('saved-links').focused);
    click('locale');assert.match(run(other[0]),/一致なし/);
    click('actions');assert.equal(by('coverage').hidden,true);
  });
});

test('unavailable media is counted once per digest, lost parents remain distinct from unchecked links',()=>{
  const view=opened.page('mist');
  assert.equal(view.posts.length,2);
  // Projection-only control. A signed history never enters through this path.
  view.posts[1].photo=view.posts[0].photo;
  view.posts[1].reference='missing';view.posts[0].reference='unchecked';
  reader(view,(by,click,find)=>{
    assert.match(by('loss-count').textContent,/1 \/ 1 · missing parents 1 · unchecked replies 1/);
    find('not in this view');
    assert.match(by('loss-count').textContent,/missing parents 1 · unchecked replies 1/);
    click('locale');
    assert.match(by('loss-count').textContent,/返信元なし 1件 · 返信先未照合 1件/);
  });
});
