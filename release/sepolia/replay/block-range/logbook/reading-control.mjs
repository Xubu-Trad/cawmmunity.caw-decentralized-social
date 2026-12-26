// DOM model for offline tests. This does not exercise native browser layout.
import assert from 'node:assert/strict';
import {encode} from './range-reader.mjs';
import {hash} from '../state/trie.mjs';
import {paint} from './reading-client.mjs';
import {journalJPEG} from '../../../../../integration/local-console/registration/post-media.mjs';

export function reader(view,fn){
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
  for(const k of ['scope','heading','locale','limit','view','record','coverage','pictures','list','gap','found','tools','find'])
    new Element('div').id=k;
  by('view').content={textContent:encode(view).toString('base64')};
  const documentValue={documentElement:{},getElementById:by,createElement:k=>new Element(k)};
  assert.equal(typeof globalThis.document,'undefined');
  assert.equal(typeof globalThis.window,'undefined');
  globalThis.document=documentValue;
  globalThis.window={addEventListener:(k,f)=>{listeners[k]=f}};
  try{
    paint(journalJPEG,h=>hash(Buffer.from(h.slice(2),'hex')));
    assert.equal(by('view'),undefined);
    fn(by,s=>by(s).events.click(),key=>{by('find').value=key;by('find').events.input({target:by('find')})},listeners);
    listeners.pagehide();
    assert.doesNotMatch(by('list').textContent,/Matches this ID · @/);
  }finally{
    delete globalThis.document;
    delete globalThis.window;
  }
}
