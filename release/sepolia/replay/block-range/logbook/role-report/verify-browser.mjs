import {createRequire} from 'node:module'
const require=createRequire(import.meta.url), __dirname=import.meta.dirname
const {join} = require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {chromium,firefox,webkit}=require(process.env.CAW_PLAYWRIGHT||'playwright')
const engine=process.argv[2]||'chromium'
const file=pathToFileURL(join(__dirname,'review.html')).href
;(async()=>{
 const browser=await ({chromium,firefox,webkit})[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,args:JSON.parse(process.env.BROWSER_ARGS||'[]')})
 try{
  let errors=[],connections=[],widths=[[320,710],[390,844],[820,1180],[1440,900],[844,390]],minimum=100,steps=0,overflow=0
  for(const js of [false,true]){
   const ctx=await browser.newContext({offline:engine!=='webkit',locale:'en',acceptDownloads:false,javaScriptEnabled:js})
   const page=await ctx.newPage()
   page.setDefaultTimeout(6500)
   page.on('request',r=>{if(!r.url().startsWith('file:'))connections.push(r.url().split(':')[0])})
   page.on('pageerror',err=>errors.push(err.name))
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,165))})
   const press=async sel=>{await page.locator(sel).click();steps++}
   await page.goto(file)
   if(!js){
    assert(await page.locator('#locked').isVisible())
    assert.equal(await page.locator('button:visible').count(),0)
    await ctx.close();continue
   }
   const read=()=>page.locator('#summary').textContent()
   const draw=async()=>{
    const size=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
      ...[...document.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height).filter(h=>h>0)])
    overflow=Math.max(overflow,size.shift());minimum=Math.min(minimum,...size)
   }
   await page.locator('#desk').waitFor()
   for(const [width,height]of widths){
    await page.setViewportSize({width,height})
    await draw()
    assert.equal(await page.locator('#phases').isVisible(),false)
    await press('[data-scope=shared]')
    await draw()
    if(process.env.CAW_CAPTURE_REVIEW==='1'&&width===1440&&engine==='chromium') await page.screenshot({path:join(__dirname,'../private-review-wide.png')})
    await press('#read')
    assert.match(await read(),/evidence is missing/)
    assert(!await page.locator('#ready').isVisible())
    for(let i=0;i<8;i++)await press('[data-phase="'+i+'"] [data-mark=s]')
    assert.equal(await read(),'')
    await press('#read')
    assert.match(await read(),/group reported agreement/)
    await press('#permission')
    assert(!await page.locator('#ready').isVisible())
    await press('#risk')
    assert(await page.locator('#ready').isVisible())
    await press('[data-phase="4"] [data-mark=d]')
    assert.equal(await read(),'')
    assert(await page.locator('[data-phase="4"] [data-mark=s]').isDisabled())
    await press('[data-phase="3"] [data-mark=g]')
    await press('#read')
    assert.match(await read(),/unresolved disagreement/)
    assert.match(await read(),/evidence is missing/)
    await draw()
    if(process.env.CAW_CAPTURE_REVIEW==='1'&&width===390&&engine==='chromium'){
      await page.locator('#result-title').evaluate(el=>el.scrollIntoView({block:'start'}))
      await page.screenshot({path:join(__dirname,'../private-review-phone.png')})
    }
    await press('#risk')
    await press('#permission')
    assert(await page.locator('#ready').isVisible())
    await page.keyboard.press('Escape')
    assert.equal(await read(),'')
    assert(await page.locator('#title').evaluate(el=>document.activeElement===el))
    await page.locator('[data-scope=ordinary]').focus()
    await page.keyboard.press('Enter')
    await press('#read')
    assert.match(await read(),/ordinary archive recovery/)
    await press('#clear')
   }
   await press('[data-scope=ordinary]');await press('#read')
   await press('#permission');await press('#risk')
   // Simulate hiding this local tab. Never attempt a display capture or
   // an automatic send, even when both sharing checks were selected.
   await page.evaluate(()=>{
     Object.defineProperty(document,'hidden',{value:true,configurable:true})
     document.dispatchEvent(new Event('visibilitychange'))
     delete document.hidden
   })
   assert.equal(await read(),'')
   assert.equal(await page.locator('#permission').getAttribute('aria-pressed'),'false')
   assert.equal(await page.locator('#risk').getAttribute('aria-pressed'),'false')
   await press('#read');await press('#risk');await press('#permission')
   await page.reload()
   assert.equal(await read(),'')
   assert(!await page.locator('#phases').isVisible())
   await page.goto(file+'?input=discard')
   assert.equal(await page.locator('#desk').isVisible(),false)
   await page.goto(file+'#ignore')
   assert.equal(await page.locator('#desk').isVisible(),false)
   await ctx.close()
  }
  assert.deepEqual(connections,[])
  assert.deepEqual(errors,[])
  assert.equal(overflow,0)
  assert.ok(minimum>=44)
  console.log(JSON.stringify({engine,version:browser.version(),widths,steps,minimum,overflow,connections:connections.length,errors:errors.length,scriptlessFallback:true,clearOnReload:true,simulatedHiddenReset:true}))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
