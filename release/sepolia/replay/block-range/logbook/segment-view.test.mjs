// In-memory interaction check for the two disposable example pages.
// Use reading-browser.py separately for layout or browser claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pieces} from './segment-control.mjs';
import {encode,bytes} from './range-reader.mjs';
import {retainIntervals,reopenIntervals} from './segments.mjs';
import {reader} from './reading-control.mjs';

test('two local views, three parties, exact charges and no fallback to a different post',()=>{
  const lots=pieces(),latest=lots.at(-1).reference;
  const receipt=encode(retainIntervals(lots,latest).record);
  const recovered=reopenIntervals(lots,latest,receipt,bytes(receipt));
  const mist=recovered.page('mist');
  reader(mist,(by,click,find)=>{
    const ledger=by('record'),feed=by('list');
    const text=s=>feed.textContent.includes(s);
    assert.ok(ledger.textContent.includes('Compare 5 storage checks'));
    for(const p of mist.checkpoints)assert.ok(ledger.textContent.includes('Block '+p.height));
    assert.ok(ledger.textContent.includes('75,900'));
    assert.ok(ledger.textContent.includes('Network payer unknown'));
    assert.ok(text('Image absent')&&text('灯をともす'));
    const target=mist.posts.find(p=>p.sequence===1);
    find(target.bookmark);
    assert.equal(feed.children.length,1);
    assert.ok(text('The light above'));
    find(target.bookmark.replace(target.bookmark.split('/')[2],'0x'+'01'.repeat(32)));
    assert.ok(text('Reference unavailable'));
    assert.ok(!text('The light above'));
    find('');
    click('actions');
    assert.equal(feed.children.length,5);
    const echo=feed.children.find(c=>c.textContent.includes('reCAW'));
    for(const address of new Set(mist.checkpoints.map(c=>c.owner)))assert.ok(echo.textContent.includes(address));
    for(const s of ['Original writer','Recipient at action','Holder at recovery','4,000 CAW','2,000 / 2,000 CAW'])
      assert.ok(echo.textContent.includes(s));
    click('changes');
    assert.equal(feed.children.length,2);
    click('locale');
    assert.ok(ledger.textContent.includes('5 時点')&&ledger.textContent.includes('未確定分'));
    assert.ok(text('譲渡先'));
    click('actions');
    assert.ok(text('実行時の受取人')&&text('投稿時の執筆者')&&text('復元時の保有者'));
    click('posts');assert.ok(text('本文は復元済み'));
  });
  reader(recovered.page('fern'),(by,click)=>{
    const feed=by('list');
    assert.ok(feed.textContent.includes('Reply link unchecked'));
    assert.ok(feed.textContent.includes('دریچه‌ای'));
    click('locale');
    assert.ok(feed.textContent.includes('返信先を未照合'));
    click('actions');assert.ok(feed.textContent.includes('reCAW'));
  });
});
