// Windows release regression. Fresh headless Chromium profiles, isolated loopback
// issuer, ephemeral DB, no installed user profiles or external network access.
import {createRequire} from 'node:module';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,out,...channels]=process.argv.slice(2);
assert(root&&out&&channels.length&&channels.every(s=>['chrome','msedge'].includes(s)));
mkdirSync(out,{recursive:true});
const fixture=fork(fileURLToPath(new URL('./preview.mjs',import.meta.url)),[resolve(root),'0','tech'],{silent:true,windowsHide:true});
fixture.stderr.on('data',b=>process.stderr.write(b));
try{
 const host=await Promise.race([
   once(fixture.stdout,'data').then(([d])=>d.toString().trim()),
   once(fixture,'exit').then(()=>{throw Error('Local fixture stopped')})
 ]);
 assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(host));
 const results=[];
 for(const channel of channels){
  const browser=await chromium.launch({channel,headless:true});
  const checks=[],errors=[];
  try{
    const page=async(width=1440,height=950)=>{
      const ctx=await browser.newContext({viewport:{width,height},locale:'en-US',reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
      const pg=await ctx.newPage();
      pg.setDefaultTimeout(30000);pg.setDefaultNavigationTimeout(60000);
      pg.on('pageerror',e=>errors.push(e.name+': '+e.message.slice(0,115)));
      return pg;
    };
    const check=(name,b)=>{assert(b,name);checks.push(name)};
    const pic=(pg,key)=>pg.screenshot({type:'jpeg',quality:87,path:join(out,channel+'-'+key+'.jpg')});
    const anon=async pg=>{
      await pg.goto(host+'/#journal/profile');
      await pg.locator('.guest a[href^="/signin-with-chatgpt"]').first().waitFor();
      assert.equal(await pg.locator('.profile-editor, #ink, a[href^="/signout-with-chatgpt"]').count(),0);
    };
    const enter=async(pg,name)=>{
      await pg.bringToFront();
      await anon(pg);
      await pg.locator('.guest a[href^="/signin-with-chatgpt"]').first().click();
      await pg.getByText(name,{exact:true}).click();
      await pg.locator('[data-local-continue]').click();
      await pg.locator('#pen-name').waitFor();
      assert.equal(await pg.locator('#pen-name').inputValue(),name);
    };
    const a=await page(),b=await page(),c=await page(390,844);
    await enter(a,'nightferry');
    await enter(b,'willowink');
    await anon(c);
    check('Two different fresh visitors sign in separately and a third stays a guest',true);
    await a.bringToFront();
    await a.evaluate(()=>{location.hash='journal'});
    const slot=a.locator('.lf-expand-desk');
    await slot.waitFor();
    check('Editor stays collapsed when browsing',!await a.locator('#ink').isVisible());
    try{ await slot.click(); }
    catch(err){
      console.error('Editor state',await a.evaluate(()=>({
        visibility:document.visibilityState,hasFocus:document.hasFocus(),
        checking:document.documentElement.hasAttribute('data-caw-check'),
        retry:Boolean(document.querySelector('.session-retry')),
        buttons:document.querySelectorAll('.lf-expand-desk').length
      })));
      await pic(a,'failed-launch');throw err;
    }
    const sample='Night watch · '+channel+' · #灯';
    await a.locator('#ink').fill(sample);
    const fileDir=process.env.CAW_SAMPLES;
    if(fileDir) {
      await a.locator('#photo-files').setInputFiles(['music.mp3','mist.gif','sea.mp4','tower.jpg'].map(f=>join(fileDir,f)));
      await a.locator('.photo-draft').nth(3).waitFor();
      check('Four prepared attachments with no automatic playback',!await a.locator('#attached-photos audio,#attached-photos video').count());
    }
    await a.keyboard.press('Escape');
    await slot.click();
    check('Draft returns after Escape',await a.locator('#ink').inputValue()===sample);
    if(fileDir)check('Files preserved on reopening',await a.locator('#attached-photos .photo-draft').count()===4);
    await a.locator('[data-act=publish]').click();
    await a.locator('.notes .note').filter({hasText:sample}).first().waitFor();
    await c.bringToFront();
    await c.goto(host+'/#journal');
    const note=c.locator('.notes .note').filter({hasText:sample}).first();
    await note.waitFor();
    check('New post attributed to the requested fictional profile', (await note.locator('.by').innerText()).includes('nightferry'));
    check('A guest has no editing tools on another author’s post',!await note.locator('[data-act=remove]').count());
    if(fileDir){
      check('All media references survive a different browser context',await note.locator('.media-proof').count()===4);
      for(const [type,tag] of [['wav','audio'],['mp4','video'],['gif','img']]){
        const card=note.locator('.folio-media[data-kind="'+type+'"]');
        await card.locator('.media-load').click();
        const el=card.locator('.media-content '+tag);
        await el.waitFor();
        const handle=await el.elementHandle();
        if(tag==='img'){
          await c.waitForFunction(node=>node.naturalWidth>0,handle);
          check('GIF decodes only on request',await el.evaluate(img=>img.naturalWidth===160));
        }else{
          await c.waitForFunction(node=>node.readyState>0||node.error,handle);
          check('Paused native '+tag+' with duration and controls',await el.evaluate(p=>p.paused&&!p.autoplay&&p.controls&&!p.error&&p.duration>1));
          await el.evaluate(async p=>{p.muted=true;await p.play()});
          await c.waitForFunction(n=>n.currentTime>0,handle);
          await el.evaluate(p=>p.pause());
          check('Manual muted playback for '+tag,await el.evaluate(p=>p.currentTime>0));
        }
        await card.locator('.media-stop').click();
      }
      check('No players left in the note after close',!await note.locator('.media-content>*').count());
    }
    await note.locator('.lf-open').click();
    await c.locator('dialog.lf-surface[open]').waitFor();
    await c.keyboard.press('Escape');
    await c.locator('dialog.lf-surface[open]').waitFor({state:'detached'});
    check('Post returns to its exact focus control',await note.locator('.lf-open').evaluate(e=>e===document.activeElement));
    await a.evaluate(()=>{location.hash='journal/profile'});
    await a.bringToFront();
    await a.locator('a[href^="/signout-with-chatgpt"]').first().click();
    await a.waitForURL(host+'/');
    await anon(a);
    await b.bringToFront();
    await b.locator('#pen-name').waitFor();
    check('One profile signed out without affecting the other',await b.locator('#pen-name').inputValue()==='willowink');
    await c.bringToFront();
    await c.goto(host+'/#boards/feed'); await c.locator('.live-grid').waitFor();
    await c.evaluate(()=>scrollTo(0,0));
    await pic(c,'phone');
    check('Phone layout has no horizontal scroll',await c.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await a.bringToFront();
    await a.evaluate(()=>{location.hash='journal'});
    await a.locator('.notes article').first().waitFor();
    const ratio=await a.evaluate(()=>document.querySelector('.reading-column').offsetWidth/document.querySelector('.live-grid').offsetWidth);
    check('Discussion column is between 65 and 75 percent',ratio>=.65 && ratio<=.75);
    await a.evaluate(()=>scrollTo(0,0));
    await pic(a,'journal');
    check('No page script errors',!errors.length);
    console.log(channel,browser.version(),checks.length,'PASS');
  } finally {
    results.push({channel,version:browser.version(),checks,errors,realHostedAccounts:false,os:process.platform});
    writeFileSync(join(out,'windows.json'),JSON.stringify(results,null,2)+'\n');
    await browser.close();
  }
 }
}finally{
 if(fixture.exitCode===null)fixture.kill();
}
