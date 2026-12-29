// Test the actual loopback Worker on three pages of posts and replies.
// No external accounts, network providers or stored sessions. To exercise
// recovery, change specific local GET replies, never the write.
import assert from 'node:assert/strict';

export async function checkPages({origin,viewport,visit,first,snap,room,engine,record,result}){
  assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
  const [w,h,lang]=viewport;
  const {ctx,p,writes,failures}=await visit(origin,w,h,lang,true);
  const row=id=>p.locator('article.note[data-note="'+id+'"]');
  const reaction=(id,act)=>row(id).locator('[data-act="'+act+'"]');
  const feed=p.locator('.notes > article.note');
  const settle=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const list=()=>p.locator('article.note[data-note]').evaluateAll(els=>els.map(el=>Number(el.dataset.note)).sort((a,b)=>a-b));
  const press=async(el,next)=>{
    const old=writes();
    await el.click();
    const selected=await el.elementHandle();
    await p.waitForFunction(button=>button.isConnected&&!button.hasAttribute('aria-busy'),selected);
    await selected.dispose();
    assert.equal(writes(),old+1);
    assert.equal(await el.getAttribute('aria-pressed'),String(next));
  };
  const older=async (sample,n)=>{
    await p.locator('[data-act=older]').click();
    await row(sample).waitFor();
    assert.equal(await feed.count(),n);
  };
  const authority='.door-bar[data-member="member"]',guest='.door-bar[data-member="guest"]';
  const proofs=[];
  let interrupt='',duplicate=false;
  try{
    await p.route(origin+'/api/flock?**',async route=>{
      const req=route.request(),u=new URL(req.url());
      if (req.method()!=='GET')return route.fallback();
      if (duplicate && Number(u.searchParams.get('before'))>1) {
        duplicate=false;
        const r=await route.fetch({maxRedirects:0});
        const page=await r.json();
        assert.equal(r.status(),200);
        assert.equal(page.posts.length,25);
        // A stale page with a duplicate at the end must add no rows.
        page.posts[24]=page.posts[23];
        return route.fulfill({response:r,json:page});
      }
      if (u.searchParams.get('before')!=='1')return route.fallback();
      const r=await route.fetch({maxRedirects:0});
      const value=await r.json();
      assert.equal(r.status(),200);
      assert.equal(value.posts.length,0);
      assert.equal(value.more,false);
      assert.equal(!!value.focus,!!u.searchParams.get('post'));
      proofs.push(u.searchParams.get('post')?'post':'person');
      if (!interrupt) return route.fulfill({response:r});
      const fault=interrupt;
      interrupt='';
      if(fault==='drop')return route.abort('failed');
      if(fault==='mixed')value.focus.board='messages';
      else if(fault==='profile')value.me.id=4;
      else throw Error('Unknown fixture');
      return route.fulfill({response:r,json:value});
    });
    await first(p,origin,'#boards/workshop',lang);
    await row(123).waitFor();
    const initial=await list();
    assert.equal(initial.length,25);
    duplicate=true;
    await p.locator('[data-act=older]').click();
    const alert=p.locator('.place-earlier');
    await alert.waitFor();
    assert(!duplicate);
    assert.equal(await alert.textContent(),await p.evaluate(()=>window.cawLanguage.message('door.earlier')));
    assert.deepEqual(await list(),initial);
    assert.equal(writes(),0);
    await older(90,50);
    assert.equal(await alert.count(),0);
    assert.equal(await p.locator(guest).count(),1);
    const invitation=row(90).locator('.door-react').first();
    await invitation.click();
    await row(90).locator('.door-next:not([hidden])').waitFor();
    assert.equal(await invitation.getAttribute('aria-expanded'),'true');
    assert.equal(writes(),0);
    await p.keyboard.press('Escape');
    await row(90).locator('.door-next').waitFor({state:'hidden'});
    assert(await invitation.evaluate(el=>el===document.activeElement));
    await invitation.click();
    await p.locator('.door-next:not([hidden]) a').click();
    await p.getByText('nightferry',{exact:true}).click();
    await p.locator('[data-local-continue]').click();
    await p.locator(authority).waitFor();
    assert.equal(writes(),0);
    await p.evaluate(()=>{location.hash='journal/post/1'});
    await row(68).waitFor();
    assert.equal(await feed.count(),25);
    const firstText=row(68).locator('.ink-more');
    await firstText.click();
    const kept=await row(68).elementHandle();
    await p.locator('[data-act=older]').focus();
    await older(39,50);
    assert(await kept.evaluate(el=>el.isConnected),'Reading page one was destroyed when adding page two');
    await kept.dispose();
    assert.equal(await firstText.getAttribute('aria-expanded'),'true');
    assert.equal(await p.evaluate(()=>document.activeElement.closest('[data-note]')?.dataset.note),'43');
    const open=row(39).locator('.lf-open');
    const text='Keep this reply on this thread · 私の下書き';
    await p.locator('.lf-expand-desk').first().click();
    await p.fill('#ink',text);
    await p.keyboard.press('Escape');
    await open.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await settle();
    const before=await list(), y=await p.evaluate(()=>scrollY);
    assert.equal(before.length,51);
    await open.click();
    await row(39).locator('.lf-detail').click();
    const onScreen=p.locator('dialog[open] article.note[data-note="39"]');
    assert.equal(await onScreen.getAttribute('data-parent'),'1');
    assert.equal(await onScreen.locator('.lf-context span').textContent(),
      await p.evaluate(()=>window.cawLanguage.message('lf.replyScope')));
    const position=p.locator('dialog[open] .lf-position');
    const marker=await position.textContent();
    const like=reaction(39,'like'),share=reaction(39,'recaw');
    assert.equal(await like.getAttribute('aria-pressed'),'false');
    await snap(p,'reply-'+w+'-before');
    await press(like,true);
    assert.equal(await onScreen.count(),1);
    assert.equal(await position.textContent(),marker);
    assert.deepEqual(await list(),before);
    await snap(p,'reply-'+w+'-liked');
    await press(share,true);
    await press(reaction(39,'follow'),true);
    assert.equal(await p.locator('button[data-act="follow"][data-key="2"][aria-pressed="true"]').count(),50);
    await p.locator('dialog[open] .lf-next').click();
    await p.locator('dialog[open] article[data-note="38"]').waitFor();
    await p.locator('dialog[open] .lf-previous').click();
    await onScreen.waitFor();
    if (!(await share.isVisible())) await row(39).locator('.lf-detail').click();
    assert.equal(await share.getAttribute('aria-pressed'),'true');
    await press(share,false);
    await p.keyboard.press('Escape');
    await settle();
    const drift=Math.abs(await p.evaluate(()=>scrollY)-y);
    assert(drift<=1,'Moved '+drift+' px after close');
    assert(await open.evaluate(el=>document.activeElement===el),'Restore focus to original trigger');
    assert.equal(await p.locator('#ink').inputValue(),text);
    // The thread reader moves original elements. A reaction in it must
    // leave all loaded replies and the reader in place.
    assert.equal(await row(39).locator('.note-source a').first().getAttribute('class'),'post-room');
    await p.locator('.lf-thread').click();
    const thread=p.locator('dialog[open][data-kind="thread"] article.note');
    assert.equal(await thread.count(),51);
    assert.deepEqual(await thread.evaluateAll(list=>list.map(row=>row.dataset.parent||'head')),
      ['head',...Array(50).fill('1')]);
    await onScreen.waitFor();
    await row(39).locator('.lf-detail').click();
    await press(like,false);
    assert.equal(await onScreen.count(),1);
    assert.deepEqual(await list(),before);
    await p.keyboard.press('Escape');
    await settle();
    await older(2,56);
    assert.equal(await like.getAttribute('aria-pressed'),'false');
    assert.equal(await p.locator('#ink').inputValue(),text);
    await room(p);
    // A board has its own rows. A failed post readback gets an explicit
    // read-only retry. Do not infer success from the POST or retry it.
    await p.evaluate(()=>{location.hash='boards/workshop'});
    await row(123).waitFor();
    await older(90,50);
    const board=await list();
    assert.equal(board.length,50);
    assert(board.every(id=>id>=74&&id<=123));
    for(const [fault,should] of [['drop',true],['mixed',false]]){
      const target=reaction(90,'like'),old=writes();
      interrupt=fault;
      await target.click();
      const hint=row(90).locator('.place-check');
      await hint.waitFor();
      assert.equal(await hint.locator('span').textContent(),await p.evaluate(()=>window.cawLanguage.message('door.confirm')));
      assert.equal(interrupt,'');
      assert.equal(writes(),old+1);
      assert.equal(await target.getAttribute('aria-disabled'),'true');
      assert.equal(await target.getAttribute('aria-pressed'),String(!should));
      await room(p);
      await target.evaluate(el=>el.click());
      assert.equal(writes(),old+1);
      if(fault==='drop')await snap(p,'board-'+w+'-retry');
      await hint.locator('button').click();
      await hint.waitFor({state:'detached'});
      assert.equal(await target.getAttribute('aria-pressed'),String(should));
      assert.equal(await target.getAttribute('aria-disabled'),null);
      assert.equal(writes(),old+1);
      assert.deepEqual(await list(),board);
    }
    await press(reaction(90,'recaw'),true);
    await room(p);
    await p.evaluate(()=>{location.hash='journal/u/willowink'});
    await p.locator('.person h2').waitFor();
    await row(5).waitFor();
    assert.equal(await p.locator('.notes article[data-parent]').count(),0);
    assert.equal(await row(39).count(),0);
    await p.locator('.by-author [data-section=replies]').click();
    await row(68).waitFor();
    await older(39,50);
    assert.equal(await p.locator('.notes article[data-parent]').count(),50);
    const who=p.locator('.person [data-act="follow"]');
    assert.equal(await who.getAttribute('aria-pressed'),'true');
    const count=await p.locator('.person small').textContent();
    await press(reaction(39,'follow'),false);
    assert.notEqual(await p.locator('.person small').textContent(),count);
    assert.equal(await who.getAttribute('aria-pressed'),'false');
    assert.equal(await feed.count(),50);
    // Removing the last connection or a shared post must update membership
    // of the current filter. Retaining the old rows here would be wrong.
    await press(who,true);
    await p.evaluate(()=>{location.hash='journal/following'});
    await row(68).waitFor();
    await older(39,50);
    assert.equal(await reaction(39,'follow').getAttribute('aria-pressed'),'true');
    await reaction(39,'follow').click();
    await p.locator('.notes [data-msg="feed.noFollowing"]').waitFor();
    assert.equal(await feed.count(),0);
    await p.evaluate(()=>{location.hash='journal/u/nightferry'});
    await row(4).waitFor();
    assert.equal(await row(90).count(),0);
    await p.locator('.by-author [data-section=reposts]').click();
    await row(90).waitFor();
    assert.equal(await reaction(90,'recaw').getAttribute('aria-pressed'),'true');
    await reaction(90,'recaw').click();
    await row(90).waitFor({state:'detached'});
    assert.equal(await feed.count(),0);
    await p.locator('.by-author [data-section=posts]').click();
    await row(4).waitFor();
    assert(await feed.count()>0);
    assert.equal(await p.locator('.person h2').count(),1);
    assert.equal(writes(),12);
    await p.evaluate(()=>{location.hash='journal/post/1'});
    await row(68).waitFor();
    await older(39,50);
    assert.equal(await p.locator('#ink').inputValue(),text);
    // Deny an inconsistent viewer on the check, even after an accepted write.
    interrupt='profile';
    await reaction(39,'like').click();
    await p.locator(guest).waitFor();
    assert.equal(await p.locator(authority+',#ink,[data-act="publish"],.place-check').count(),0);
    assert.equal(interrupt,'');
    assert.equal(writes(),13);
    assert.equal(proofs.length,15);
    assert.deepEqual(failures,[]);
    assert.deepEqual(await p.evaluate(()=>window.__testPolicy),[]);
    const recordRow={engine,w,h,lang,writes:writes(),checks:proofs.length,drift,
      expanded:before.length-1,threadReplies:56,board:board.length,draft:true,retries:2,viewerRefused:true,
      duplicateRefused:true,guestPrompt:true,guestWrites:0,olderKeptCards:true,filtersUpdated:true};
    result.rows.push(recordRow); record();
    console.log('PASS',engine,w,lang,'replies 56, board 50, retries 2, scroll drift',drift);
  }catch(e){
    console.error('Step',w,'writes',writes(),'reads',proofs.length,'interrupt',interrupt,failures);
    await snap(p,'stop-'+w).catch(()=>{});
    throw e;
  }finally{await ctx.close()}
}
