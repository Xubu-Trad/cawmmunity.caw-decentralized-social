// Review only. Adapt bytes in memory. No write, fetch, credential or live session.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {render} from './render.mjs';

export const base='184f5ac48a041ba8b53359d74ebba5b74f4b6c2c';
const pins={
  'i-social.js':'bbbf859e9734e67eac7031f79ce4581b991f6ea471ce21687fb48be5c6bf97f0',
  'first-light.css':'7b61bb16c16390957057143bc2bcc3024e5b76e0ab5bfdb2f75785244899ca6b'
};
function exact(text,needle,addition){
  const pos=text.indexOf(needle);
  assert(pos>=0&&pos===text.lastIndexOf(needle),'Journal insertion point changed');
  return text.slice(0,pos)+addition+text.slice(pos);
}
function reviewCard(root,hide){
  const lang=document.documentElement.lang;
  if(lang!=='en'&&lang!=='ja')return;
  const spot=root.querySelector('.reading-column > .live-heading');
  if(!spot||root.querySelector('.line-question'))return;
  const ja=lang==='ja';
  const box=document.createElement('aside');
  box.className='line-question';
  box.setAttribute('aria-label',ja?'検討中の問い':'Open question');
  const link=document.createElement('a');
  link.href='./review-questions.html#'+lang+'-05';
  link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
  const title=document.createElement('strong');
  title.textContent=ja?'「いいね」の報酬は誰に？':'Who earns a like?';
  const cue=document.createElement('span');
  cue.textContent=ja?'案を比べる · 全14問 · 下書きのみ ↗':'Compare ideas · All 14 · Draft only ↗';
  link.append(title,cue);
  link.setAttribute('aria-label',title.textContent+' '+cue.textContent+
    (ja?'（新しいタブ）':' (new tab)'));
  const close=document.createElement('button');
  close.type='button';
  close.textContent='×';
  close.setAttribute('aria-label',ja?'この問いを閉じる':'Dismiss this question');
  close.addEventListener('click',()=>{
    hide();box.remove();
    spot.querySelector('button[data-act="refresh"]')?.focus({preventScroll:true});
  });
  box.append(link,close);spot.before(box);
}
const styles=`
#main .reading-column>.line-question{
  display:flex;justify-content:space-between;align-items:center;
  gap:.5rem;max-width:100%;padding:.36rem .6rem .36rem 1rem;
  border:1px solid var(--lf-edge,currentColor);border-inline-start:3px solid var(--lf-light,currentColor);
  border-radius:.42rem;background:var(--tint,transparent);margin:.65rem 0 .85rem;
}
#main .line-question>a{
  display:flex;align-items:baseline;flex-wrap:wrap;align-content:center;
  gap:.08rem 1rem;min-width:0;min-height:44px;padding:.18rem 0;
  font:500 1rem/1.4 var(--lf-sans,system-ui);color:inherit;
  text-decoration:none;text-transform:none;text-align:start;overflow-wrap:anywhere;
}
#main .line-question>a strong{font-weight:650}
#main .line-question>a span{font-size:.94rem;text-decoration:underline;text-underline-offset:.2em}
#main .line-question>button{
  min-width:44px;min-height:44px;padding:0;flex:0 0 44px;
  background:none;color:inherit;border:1px solid transparent;
  border-radius:.4rem;font:500 1.4rem/1 system-ui;
}
#main .line-question>:is(a,button):is(:hover,:focus-visible){
  outline:2px solid currentColor;outline-offset:1px;
}
`;
export function preview(js,css){
  const original={'i-social.js':js,'first-light.css':css};
  for(const [path,hash] of Object.entries(pins))
    assert.equal(createHash('sha256').update(original[path]).digest('hex'),hash,path);
  const handler="  function openJournal(root, path, board, topics) {";
  const tail="      const description=root.querySelector('.about-journal');";
  let out=exact(js,handler,"  let questionHidden=false;"+'\n  '+reviewCard.toString()+'\n');
  out=exact(out,tail,
    "      if(path==='journal'&&!board&&!questionHidden)reviewCard(root,()=>{questionHidden=true});\n");
  return {'i-social.js':out,'first-light.css':css+'\n'+styles,'review-questions.html':render()};
}
