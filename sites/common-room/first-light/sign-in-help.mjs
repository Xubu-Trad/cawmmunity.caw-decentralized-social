// Read-only in both modes. No provider navigation, cookies supplied by a user,
// profile actions or real sign-in. Capture only the public help copy.
import assert from 'node:assert/strict';
import {delivery} from './read-reply.mjs';
import {join} from 'node:path';

export async function checkSignInHelp({site,origin,visit,first,room,result,record,picker,note,out,engine}){
  const cases=[[390,844,'en'],[390,844,'ja'],[1440,900,'en'],[1440,900,'ja'],[820,1180,'ja'],[360,780,'fa']];
  for(const [w,h,lang] of cases){
    const {p,ctx,failures,languages,writes}=await visit(origin,w,h,lang);
    try{
      const profile=site==='tech';
      await first(p,origin,profile?'#journal/profile':'',lang);
      const notice=p.locator('#changes [data-msg="visit.edition"]');
      assert.equal(await notice.textContent(),note[lang][2]);
      const checks={site,w,h,lang,releaseNote:true};
      if(profile){
        for(const route of ['#journal/profile','#journal/general']){
          if(route!=='#journal/profile'){
            await p.locator('.reader-tabs[data-access="nav.journal"] a[href="#journal/general"]').click();
            await p.waitForFunction(r=>location.hash===r,route);
          }
          const sign=p.locator('.door-bar[data-member="guest"] a[href^="/signin-with-chatgpt"]');
          const dest='/signin-with-chatgpt?return_to='+encodeURIComponent('/'+route);
          await p.waitForFunction(want=>[...document.querySelectorAll('.door-bar a')].some(x=>x.getAttribute('href')===want),dest);
          assert.equal(await sign.getAttribute('target'),'_top');
          assert.equal(await sign.getAttribute('href'),dest);
          assert.equal(await p.locator('.door-bar[data-member="member"], [data-local-continue], a[href^="/signout-"], [data-act="publish"]').count(),0);
          const help=p.locator('.door-picker');
          await help.waitFor({state:'attached'});
          const hidden=p.locator('details:not([open]):has(.door-picker) > summary');
          if(await hidden.count())await hidden.first().click();
          await help.waitFor();
          assert.equal(await help.textContent(),picker[lang]);
          const support=p.locator('.support-route a');
          assert.equal(await support.getAttribute('href'),'https://help.openai.com/');
          assert.equal(await support.getAttribute('referrerpolicy'),'no-referrer');
          assert.equal(await support.getAttribute('rel'),'noopener noreferrer');
          await room(p);
          if(route==='#journal/profile' && engine==='chromium'){
            const panel=help.locator('..');
            await panel.scrollIntoViewIfNeeded();
            await p.evaluate(()=>document.fonts.ready);
            await panel.screenshot({path:join(out,'notice-'+lang+'-'+w+'.png'),timeout:20000});
          }
          checks[route]=true;
        }
      }
      await room(p);
      assert.equal(writes(),0);
      assert.deepEqual(failures,[]);
      assert(languages.every(([,status])=>status===200));
      if(lang!=='en')assert(languages.length);
      const policy=await delivery(p);
      result.rows.push({...checks,localeFiles:languages.length,writes:writes(),policy});
      record();
      console.log('Verified sign-in help',site,w,lang);
    }finally{await ctx.close()}
  }
}
