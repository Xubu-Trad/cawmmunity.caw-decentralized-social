"""Public reading, isolated loopback. Optional browser model is a labeled test double."""
from runroom import *
out=outdir(sys.argv[3]);data=[]
adapter="""(()=>{
const log=window.localOnly=[];
const close=()=>{};
class D{
 static async availability(){return 'available'}
 static async create(){return new D()}
 async detect(s){log.push(['detect',s]);return [{detectedLanguage:'en',confidence:0.998}]}
 destroy(){}
}
class T{
 static async availability(){return window.testPack||'available'}
 static async create(opts){log.push(['create',opts.sourceLanguage,opts.targetLanguage]);return new T(opts)}
 constructor(opts){this.opts=opts}
 async translate(s){log.push(['translate',s]);await new Promise(r=>setTimeout(r,42));
  return '⟦'+this.opts.targetLanguage+'⟧ <strong> '+s;}
 destroy(){}
}
Object.defineProperty(globalThis,'LanguageDetector',{value:D,configurable:true});
Object.defineProperty(globalThis,'Translator',{value:T,configurable:true});
})();"""
def run(b,engine,w,h,base):
    errors=[];network=[]
    row={'engine':engine,'version':b.version,'screen':[w,h],'ok':False,'checks':[],
         'method':'Fictional local account and local browser translator test double. No hosted data or language server.'}
    data.append(row)
    def step(passed,name):
        assert passed,name
        row['checks'].append(name)
    ctx,p=fresh(b,engine,w,h,base,errors,auth=True,network=network)
    p.add_init_script(adapter)
    def open_topic(url):
        with p.expect_response(lambda r:'/api/flock?' in r.url and 'presence' not in r.url and r.request.method=='GET'):
            p.goto(base+'#'+url)
        p.locator('.commons .notes').first.wait_for(state='attached')
    def publish(text):
        pen=p.locator('#ink')
        pen.wait_for(state='attached')
        if not pen.is_visible():p.locator('.lf-expand-desk').first.click()
        pen.fill(text)
        step(p.evaluate("needle=>!localOnly.some(r=>r[1]===needle)",text),'Draft excluded from translation')
        with p.expect_response(lambda r:r.url.startswith(base+'api/flock') and r.request.method=='POST') as resp:
            p.click('[data-act=publish]')
        step(resp.value.ok,'Publish approved local post or reply')
        p.locator('article.note').filter(has_text=text).first.wait_for(state='attached')
    def change(lang):
        p.click('#gate .choose-language');p.click('#language-sheet [data-pick="'+lang+'"]')
        until(p,'l=>document.documentElement.lang===l',arg=lang)
    try:
        initial(p,base,'en','#journal/profile')
        p.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
        p.get_by_text('nightferry',exact=True).click()
        p.locator('[data-local-continue]').click()
        p.locator('#pen-name').wait_for()
        p.goto(base+'#boards');p.locator('#board-search').wait_for()
        codes=p.locator('.reader-chapter a[data-code]')
        pairs=codes.evaluate_all('list=>list.map(a=>[a.dataset.code,a.getAttribute("href")])')
        step(len(pairs)==29 and len(set(x[0] for x in pairs))==29,'All CAW labels in the directory')
        p.fill('#board-search','/caw/')
        step(p.locator('.reader-chapter a[data-code]:visible').count()==1,'Filter by /caw/')
        p.locator('.reader-chapter a[data-code=caw]').click()
        p.locator('#ink').wait_for(state='attached')
        step(not p.locator('.note[data-note]').count(),'New topic starts empty despite Journal activity')
        publish('Welcome to CAW')
        root=p.locator('article.note[data-note]').first
        nid=root.get_attribute('data-note')
        step(root.locator('.note-source [href="#boards/feed"]').count()==1,'Post returns to the same board')
        open_topic('journal/post/'+nid)
        publish('Thank you')
        step(p.locator('article.note[data-note]').count()==2,'Parent and reply')
        change('ja')
        target=p.locator('.note .r-output')
        target.first.wait_for()
        until(p,"document.querySelectorAll('.r-output').length===2")
        step(set(target.all_text_contents())==set(p.evaluate("cawPhrases.ja.slice(1,3)")),'Offline complete greetings, both post and comment')
        root=p.locator('[data-note="'+nid+'"]')
        root.locator('.public-reader button').first.click()
        step(root.locator('.note-copy').is_visible() and root.locator('.note-copy').text_content()=='Welcome to CAW','Original untouched')
        root.locator('.public-reader button').first.click()
        await_ja=target.first
        await_ja.wait_for()
        open_topic('boards/workshop')
        step(p.locator('article.note').count()==1 and not p.locator('article.note').filter(has_text='Welcome to CAW').count(),'Workshop did not inherit a different post')
        p.locator('.r-output').first.wait_for()
        step(p.locator('.r-output').first.inner_text().startswith('⟦ja⟧') and p.locator('.r-output strong').count()==0,'Model output is text, never HTML')
        p.click('#gate .choose-language');p.locator('#language-sheet .room-check input').uncheck()
        p.keyboard.press('Escape')
        step(p.locator('.note-copy').first.is_visible() and not p.locator('.r-output').count(),'Turn automatic translation off')
        p.click('#gate .choose-language');p.locator('#language-sheet .room-check input').check()
        p.keyboard.press('Escape')
        p.locator('.r-output').first.wait_for()
        change('es');change('fa')
        until(p,"document.querySelector('.r-output')?.lang==='fa'")
        step(p.locator('.r-output').first.inner_text().startswith('⟦fa⟧'),'Stale result cannot replace selected language')
        open_topic('journal/post/9')
        until(p,"document.querySelectorAll('.r-output').length===3")
        step(all(s.startswith('⟦fa⟧') for s in p.locator('.r-output').all_text_contents()),'Translate arbitrary public posts and replies via adapter')
        step(p.evaluate("!localOnly.some(x=>String(x[1]).includes('Drawing the towers'))"),'No profile text translated')
        p.evaluate("window.testPack='downloadable'")
        change('it')
        p.locator('.r-translator').first.wait_for()
        step(not p.evaluate("localOnly.some(r=>r[0]==='create'&&r[2]==='it')"),'No automatic language pack download')
        r=p.locator('.r-translator').first
        r.locator('summary').click()
        r.locator('button[data-msg="r.download"]').click()
        p.locator('.r-output').first.wait_for()
        step(p.locator('.r-output').first.get_attribute('lang')=='it','Explicit local pack gesture')
        p.evaluate("window.testPack='unavailable'");change('tr')
        p.locator('.r-translator').first.wait_for()
        step(p.locator('.note-copy').first.is_visible() and not p.locator('.r-output').count(),'Unsupported pair keeps the original')
        change('en')
        open_topic('boards/feed')
        step(p.locator('.note[data-note]').count()==2,'Only the post and reply in /caw/')
        for code,href in pairs[1:]:
            open_topic(href[1:])
            count=p.locator('.note[data-note]').count()
            expect=1 if code in ['dev','w'] else 0
            step(count==expect,'No cross-topic records /'+code+'/')
        open_topic('journal')
        step(p.locator('.note[data-note]').count()==15,'Combined Journal includes the conversations')
        step(not errors,'No network escape or browser error')
        row['ok']=True
    except Exception:
        print(engine,row['checks'][-3:],errors,flush=True)
        try:shot(p,out,engine+'-failure')
        except Exception:pass
        raise
    finally:
        print(engine,len(row['checks']),row['ok'],flush=True)
        ctx.close();write(out,'translation',data)
with sync_playwright() as pw:
    for engine,w,h in [('chromium',1440,900),('webkit',390,844),('firefox',820,1180)]:
        if sys.argv[4:] and engine not in sys.argv[4:]:continue
        with start(sys.argv[1],sys.argv[2],'tech') as base,browser(pw,engine) as b:run(b,engine,w,h,base)
