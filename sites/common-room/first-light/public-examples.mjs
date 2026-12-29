// Optional, anonymous checks for the publicly reported discussion examples.
// No posts or account data in the output. Mutable example IDs are not fixtures.
import assert from 'node:assert/strict';
import {delivery} from './read-reply.mjs';

export async function publicExamples({viewport,visit,first,room,result}){
 assert.equal(result.mode,'tech');
 const [w,h,lang]=viewport;
 const origin='https://cawmmunity.tech';
 const {p,ctx,writes,failures}=await visit(origin,w,h,lang);
 let step='open';
 try{
   const row=n=>p.locator('article.note[data-note="'+n+'"]');
   const guest=async()=>{await p.locator('.door-bar[data-member=guest]').waitFor();
     assert.equal(await p.locator('[data-member-exit],[href="#journal/activity"],a[href^="/signout-"],[data-act=publish]').count(),0)};
   await first(p,origin,'#journal',lang);
   await guest();
   await row(14).waitFor();
   const list=await p.locator('.notes > article.note').evaluateAll(nodes=>nodes.map(n=>({
     id:Number(n.dataset.note),parent:Number(n.dataset.parent)||0,
     room:n.querySelector('.post-room')?.getAttribute('href'),
     ref:n.querySelector('.thread-origin a,.thread-credit')?.getAttribute('href')})));
   assert(list.length>0&&new Set(list.map(r=>r.id)).size===list.length);
   assert(list.every((a,i)=>a.room&&/^#(?:boards|journal)(?:[/]|$)/.test(a.room)&&(!i||list[i-1].id>a.id)));
   step='parent';
   const current=list.find(r=>r.id===14);
   assert.equal(current.parent,13);
   assert.equal(current.ref,'#journal/post/13');
   assert.equal(current.room,'#journal/general');
   assert.equal(await row(14).locator('.thread-origin bdi').first().textContent(),
     await row(13).locator('.by > a bdi').first().textContent());
   const replyLink=row(13).locator('.reply-link');
   const head=await row(13).locator('.by > a').getAttribute('href');
   const who=await row(14).locator('.by > a').getAttribute('href');
   assert(head!==who&&who.startsWith('#journal/u/'));
   assert(await replyLink.locator('[data-msg="feed.replies"]').evaluate(el=>el.getBoundingClientRect().width<=1));
   assert(await replyLink.locator('bdi').isVisible());
   step='line breaks';
   const visibleReplies=list.filter(q=>q.parent);
   for(const {id:n} of visibleReplies){
     await row(n).waitFor({state:'attached'});
     assert.equal(await row(n).locator('.ink-title').count(),0)
   }
   step='quotation';
   let words=row(11).locator('.note-copy .folio-card[href="#journal/post/10"] .folio-words');
   await words.waitFor({state:'attached'});
   const brief=await words.textContent();
   const hasDots=brief.trimEnd().endsWith('…');
   const complete=await row(10).locator('.note-copy').innerText();
   const lines=complete.split(/\n/).map(x=>x.trim()).filter(Boolean);
   if(!hasDots)assert(lines.length<=1||brief.includes(lines.at(-1).trim().slice(-8)),'check preview coverage');
   await room(p);
   step='reader';
   await replyLink.click();
   await p.waitForURL('**/#journal/post/13');
   await p.locator('.lf-thread').waitFor();
   await p.locator('.lf-thread').click();
   await p.locator('dialog[open][data-kind="thread"] article.note[data-note="14"]').waitFor();
   const parents=await p.locator('dialog[open][data-kind="thread"] article.note').evaluateAll(ns=>ns.map(el=>Number(el.dataset.parent)||0));
   assert(parents.length>1&&parents[0]===0&&parents.slice(1).every(n=>n===13));
   await p.keyboard.press('Escape');
   await p.locator('dialog[data-kind=thread][open]').waitFor({state:'hidden'});
   step='profile';
   await row(14).locator('.by > a').click();
   await p.locator('.by-author [data-section=posts][aria-current=page]').waitFor();
   const topLevel=await p.locator('.notes > article.note').count();
   const own=await p.locator('.notes > article.note').evaluateAll((ns,author)=>ns.every(n=>!n.dataset.parent&&n.querySelector('.by > a')?.getAttribute('href')===author),who);
   assert(own);assert.equal(await row(14).count(),0);
   await p.locator('.by-author [data-section=replies]').click();
   await row(14).waitFor();
   assert(await p.locator('.notes > article.note').evaluateAll((ns,author)=>ns.length>0&&ns.every(n=>n.dataset.parent&&n.querySelector('.by > a')?.getAttribute('href')===author),who));
   await room(p);
   step='board';
   await row(14).locator('.post-room').click();
   await p.waitForURL('**/#journal/general');
   await p.locator('.person').waitFor({state:'detached'});
   await row(14).waitFor();
   assert(await p.locator('.notes > article.note .post-room').evaluateAll(ns=>ns.length>0&&ns.every(n=>n.getAttribute('href')==='#journal/general')));
   await guest();await room(p);
   // The examples are mutable. Record a removed or absent reply explicitly.
   const examples={};let earlier=0;
   for(const n of [15,16]){
     step='open example '+n;
     earlier+=(await delivery(p)).blocked;
     await p.goto(origin+'/#journal/post/'+n,{waitUntil:'domcontentloaded'});
     await p.reload({waitUntil:'domcontentloaded'});
     await guest();
     const missing=p.locator('[data-msg="feed.removed"],[data-msg="error.post"]');
     await row(n).or(missing).first().waitFor();
     if(await row(n).count()){
       assert(await row(n).getAttribute('data-parent'));
       assert.equal(await row(n).locator('.ink-title').count(),0);
       examples[n]='verified';
     }else{
       assert(!list.some(q=>q.id===n));
       examples[n]=(await missing.first().getAttribute('data-msg'))==='feed.removed'?'removed':'unavailable';
     }
   }
   await guest();await room(p);
   assert.equal(writes(),0);assert.deepEqual(failures,[]);
   const {blocked}=await delivery(p);
   result.rows.push({w,h,lang,posts:list.length,boardLinks:list.length,replies:list.filter(a=>a.parent).length,context:list.filter(a=>a.ref).length,original:true,hasDots,visibleCount:true,visibleRepliesWithoutAutoHeading:visibleReplies.length,examples,threadSize:parents.length,own,topLevel,repliesSeparated:true,guest:true,writes:writes(),earlier,reports:blocked});
   console.log('Examples checked',w,lang);
 } catch (e){console.error('Stage',step,e.name);throw new Error('Check public examples at '+w+' '+step)}finally{await ctx.close()}
}
