// In-memory interaction check for the two disposable example pages.
// Use reading-browser.py separately for layout or browser claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pieces} from './segment-control.mjs';
import {encode,bytes} from './range-reader.mjs';
import {retainIntervals,reopenIntervals} from './segments.mjs';
import {paint} from './reading-client.mjs';
import {journalJPEG} from '../../../../../integration/local-console/registration/post-media.mjs';

function reader(view,fn){
  const nodes=new Map(),listeners={};
  class Element {
    children=[];attrs={};events={};value='';
    constructor(tag){this.tag=tag}
    set id(key){this.key=key;nodes.set(key,this)}
    set textContent(text){this.children=[String(text)]}
    get textContent(){return this.children.map(e=>typeof e==='string'?e:e.textContent).join(' ')}
    append(...entries){this.children.push(...entries)}
    replaceChildren(...entries){this.children=entries}
    setAttribute(k,v){this.attrs[k]=v}
    addEventListener(k,f){this.events[k]=f}
    remove(){nodes.delete(this.key)}
    focus(){this.focused=true}
  }
  const by=key=>nodes.get(key);
  for(const k of ['scope','heading','locale','limit','view','record','pictures','list','found','tools','find'])
    new Element('div').id=k;
  by('view').content={textContent:encode(view).toString('base64')};
  const documentValue={documentElement:{},getElementById:by,createElement:k=>new Element(k)};
  assert.equal(typeof globalThis.document,'undefined');
  assert.equal(typeof globalThis.window,'undefined');
  globalThis.document=documentValue;
  globalThis.window={addEventListener:(k,f)=>{listeners[k]=f}};
  try{
    paint(journalJPEG);
    assert.equal(by('view'),undefined);
    fn(by,s=>by(s).events.click(),key=>{by('find').value=key;by('find').events.input({target:by('find')})});
    listeners.pagehide();
  }finally{
    delete globalThis.document;
    delete globalThis.window;
  }
}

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
