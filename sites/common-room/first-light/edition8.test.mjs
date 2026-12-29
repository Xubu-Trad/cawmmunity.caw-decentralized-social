import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';
import {packBytes,unpackArt} from './packed-art.mjs';
import {cite,cancelCitation,draftCitations} from './folios.mjs';

const line='> @nightbird · #journal/post/17';
const article={dataset:{note:'17'},querySelector:()=>({textContent:'@nightbird'})};
function editor(text=''){
  const draft={body:text,photos:[]};
  const input={value:text,signals:0,focus(){},setRangeText(t,a,b){
    assert.equal(a,b);assert.equal(a,this.value.length);
    this.value+=t;
  },dispatchEvent(e){
    assert.equal(e.type,'input');assert(e.bubbles);
    delete draft.autoQuote;
    draft.body=this.value;this.signals++;
  }};
  return {draft,input};
}
test('Three quote / cancel cycles leave an empty public composer empty',()=>{
  const {draft,input}=editor();
  for(let k=0;k<3;k++){
    cite(input,article,draft);
    assert.equal(draft.body,line+'\n');
    const n=input.signals;
    cite(input,article,draft);
    assert.equal(input.signals,n);
    cancelCitation(input,draft);
    assert.equal(input.value,'');assert.equal(draft.body,'');
  }
});
test('A reference deduplicates only on a whole line and never overwrites text or an attachment',()=>{
  for(const body of ['Draft\n'+line,line,line+'\n','私の下書き\n'+line+'\n本文','\n'+line+'\n']){
    const {draft,input}=editor(body);
    cite(input,article,draft);cancelCitation(input,draft);
    assert.equal(input.signals,0);assert.equal(input.value,body);
  }
  for(const body of [line+'0',' '+line,'書き込み 👩‍💻',line+'  ']){
    const {draft,input}=editor(body);
    cite(input,article,draft);cancelCitation(input,draft);
    assert.equal(draft.body,body+'\n'+line+'\n');
  }
  const {draft,input}=editor();
  cite(input,article,draft);draft.photos.push({});cancelCitation(input,draft);
  assert.equal(draft.body,line+'\n');
  input.dispatchEvent(new Event('input',{bubbles:true}));
  draft.photos=[];cancelCitation(input,draft);
  assert.equal(draft.body,line+'\n');
});
test('Only the currently displayed original can supply draft context. Never fetch a pasted reference.',()=>{
  const post={id:17,name:'nightbird',body:'Original words'};
  const rows=new Map([['17',post]]);
  assert.deepEqual([...draftCitations(line+'\n'+line+'\n',rows).values()],[post]);
  for(const value of [line+'0',line.replace('nightbird','different'),'draft '+line,line+'?','x'.repeat(841)+'\n'+line])
    assert.equal(draftCitations(value,rows).size,0);
  for(const bad of [{...post,removed:true},{...post,id:2},{...post,body:undefined},{...post,name:'different'}])
    assert.equal(draftCitations(line,new Map([['17',bad]])).size,0);
  assert.equal(draftCitations(line,new Map()).size,0);
});

test('Packing preserves every byte, all tail lengths and JSON strings',()=>{
  for(let i=0;i<550;i++){
    const bytes=Buffer.from(Array.from({length:i},(_,n)=>(n*149+i)&255));
    const packed=packBytes(bytes);
    assert.equal(packed.length,Math.ceil(bytes.length*8/13)*2);
    assert.equal(JSON.stringify(packed).length,packed.length+2);
    assert.deepEqual(Buffer.from(unpackArt(packed,bytes.length)),bytes);
  }
  const bytes=Buffer.alloc(1024*1024,255);
  const text=packBytes(bytes);
  assert(text.length<bytes.toString('base64').length);
  assert(Buffer.from(unpackArt(text,bytes.length)).equals(bytes));
});
test('Malformed or noncanonical inputs and unexpected sizes stop before display',()=>{
  for(const [s,n] of [['!',1],['!!',0],['~}',1],['~~',1],['!~',1],['!!',-1],['!!',2**32],
    ['! ',1],['\u0000!',1],['\\!',1],['!"',1],['!あ',1],['!!',1.1],[null,1]])
    assert.throws(()=>unpackArt(s,n));
});
for(const site of ['tech','codes'])test('Served bytes match every original artwork file on '+site,
  {skip:!process.env.CAW_TECH},async()=>{
    const project=join(process.env.CAW_TECH,'..','cawmmunity.'+site);
    const pins=JSON.parse(readFileSync(join(import.meta.dirname,'../lanterns/results/build.json'))).builds[site].files;
    const worker=(await import(pathToFileURL(join(project,'dist/server/index.js')))).default;
    let checked=0;
    const digests=new Set();
    for(const file of readdirSync(join(project,'public')).filter(name=>name.endsWith('.webp'))){
      const url='https://cawmmunity.'+site+'/'+file;
      const res=await worker.fetch(new Request(url),{});
      assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/webp');
      const bytes=Buffer.from(await res.arrayBuffer());
      const hash=createHash('sha256').update(bytes).digest('hex');
      assert(bytes.equals(readFileSync(join(project,'public',file))),file);
      if(Object.hasOwn(pins,file)){assert.equal(hash,pins[file]);checked++;}
      assert(!digests.has(hash),file);digests.add(hash);
    }
    assert.equal(checked,829);
    const head=await worker.fetch(new Request('https://cawmmunity.'+site+'/tech-vale.webp',{method:'HEAD'}),{});
    assert.equal(head.status,200);assert.equal(head.body,null);
  });
