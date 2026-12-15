"""Local-only cross-language regression. Run against the exact packed files."""
import argparse, json, os, re, subprocess, traceback
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from screens import fixture, service, switch, legacy, navigate, submit, read, LANGUAGES, HERE
fits=legacy['fits']
finish=legacy['finish']
fees={'post':(0,5000),'like':(1600,400),'recaw':(2000,2000),'follow':(24000,6000)}

def calculator(browser,origin,width,save):
    issues=[]
    page=fixture(browser,origin,width,issues)
    page.set_default_timeout(5000)
    navigate(page,origin,'#explore')
    table=page.locator('details.fee-table')
    if not table.evaluate('e=>e.open'):
        table.locator('summary').click()
    page.locator('#example-amount').wait_for()
    def number(selector):
        val=page.locator(selector).text_content()
        return int(''.join(c for c in val if c.isdecimal()))
    amount=page.locator('#example-amount')
    answer=page.locator('#example-result bdi')
    amount.fill('40000.000000000000000001')
    for lang in LANGUAGES:
        switch(page,lang)
        expect(page.locator('#quick-mode')).to_have_accessible_name(re.compile('.+'))
        for mask in range(16):
            page.evaluate("""bits=>{
               const items=[...document.querySelectorAll('.fees input[type=checkbox]')];
               if(items.length!==4)throw Error('four fees');
               for(const box of items)box.checked=bits.includes(box.name);
               items[0].dispatchEvent(new Event('change',{bubbles:true}));
            }""",[key for i,key in enumerate(fees) if mask&(1<<i)])
            a,b=[sum(v[j] for i,v in enumerate(fees.values()) if mask&(1<<i)) for j in (0,1)]
            assert (number('#direct'),number('#pool'),number('#total'))==(a,b,a+b)
            delta=(400 if mask&2 else 0)+(2000 if mask&4 else 0)
            assert [int(''.join(c for c in val if c.isdecimal())) for val in table.locator('.compare b').all_text_contents()]==[a,b,a+delta,b-delta]
            assert int(answer.get_attribute('data-units'))==(40000-a-b)*10**18+1
        expect(page.locator('#example-result [data-msg="globe.short"]')).to_be_visible()
        fits(page,'all fees '+lang)
        if lang in ['fa','es']:
            page.locator('#example-result').evaluate("e=>e.scrollIntoView({block:'center'})")
            save(page,'fees-'+lang)
    amount.fill('1.020')
    expect(amount).to_have_attribute('aria-invalid','true')
    switch(page,'en')
    expect(answer).to_have_count(0)
    expect(amount).to_have_value('1.020')
    amount.fill('1.0203')
    expect(answer).to_have_count(1)
    switch(page,'fa')
    amount.fill('۴۱۰۰۰٫۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۱')
    assert answer.get_attribute('data-units')=='1'
    switch(page,'ja')
    expect(amount).to_have_value('41000.000000000000000001')
    for invalid in ['1,000','1.2345678901234567891','4e9','0xabc','1_000','\u202e54','-8','9'*79]:
        amount.fill(invalid)
        expect(answer).to_have_count(0)
        expect(amount).to_have_attribute('aria-invalid','true')
    finish(page,issues)

def offline(browser,origin,width,save):
    mock=json.loads(subprocess.check_output(['node',str(HERE/'sample.mjs')]))
    address=mock['proof']['address']
    chosen=mock['block']['hash']
    issues=[]
    page=fixture(browser,origin,width,issues)
    page.set_default_timeout(6000)
    page.add_init_script("""Date.now=()=>1800000000000;
        window.discovery=0; addEventListener('eip6963:requestProvider',()=>window.discovery++)""")
    page.goto(origin+'/ledger.html')
    expect(page.locator('#account')).to_be_visible()
    expect(page.locator('#connect,#switch,#action,#sign')).to_have_count(0)
    page.locator('#account').fill(address)
    page.locator('#trusted').fill(chosen)
    def upload(obj):
        data=json.dumps(obj).encode() if isinstance(obj,dict) else obj
        page.locator('#proofFile').set_input_files({'name':'test.json','mimeType':'application/json','buffer':data})
        page.locator('#checkProof').click()
    def unverified(reason='globe.offlineRejected'):
        expect(page.locator('#proof')).to_have_attribute('data-msg',reason)
        for key in ('eth','address','blockHash','personal','available','stake','owner','epoch'):
            expect(page.locator('#entry-'+key)).to_have_attribute('data-msg','balance.unknown')
    upload(mock)
    expect(page.locator('#proof')).to_have_attribute('data-msg','globe.offlineMatched')
    page.locator('#record summary').click()
    for lang in LANGUAGES:
        switch(page,lang)
        expect(page.locator('#entry-address')).to_have_text(address)
        expect(page.locator('#entry-blockHash')).to_have_text(chosen)
        expect(page.locator('#trusted')).to_have_value(chosen)
        expect(page.locator('#entry-eth')).to_have_text('1.234567890123456789 ETH')
        assert page.locator('#entry-blockHash').evaluate('e=>getComputedStyle(e).direction')=='ltr'
        fits(page,'proof '+lang)
        if lang=='fa':
            page.locator('#ledger').evaluate("e=>e.scrollIntoView({block:'start'})")
            save(page,'balance-fa')
    for changed in [dict(mock,chainId='0x1'),dict(mock,proof=dict(mock['proof'],balance='0x4')),
                    dict(mock,block=dict(mock['block'],number='0x12')),b'{',b'0'*(1048576+1)]:
        upload(changed);unverified()
    page.locator('#trusted').fill('0x'+'4'*64)
    upload(mock);unverified()
    page.locator('#trusted').fill(chosen)
    page.locator('#account').fill('0x'+'1'*40)
    upload(mock);unverified()
    page.locator('#account').fill(address)
    # The old panel kept showing a valid balance at exactly 7200 seconds
    # while a fresh check of the same file was already refused.
    def age(seconds):
        page.evaluate('(ms)=>{Date.now=()=>ms}',(int(mock['block']['timestamp'],16)+seconds)*1000)
    for lang,wake in [('ja',None),('fa','visibilitychange'),('es','focus'),('en','pageshow')]:
        switch(page,lang)
        age(7199)
        upload(mock)
        expect(page.locator('#proof')).to_have_attribute('data-msg','globe.offlineMatched')
        expect(page.locator('#entry-eth')).to_have_text('1.234567890123456789 ETH')
        age(7200)
        if wake:
            page.evaluate("""event=>(event==='visibilitychange'?document:window)
                         .dispatchEvent(new Event(event))""",wake)
            assert page.locator('#proof').get_attribute('data-msg')=='balance.stale'
        unverified('balance.stale')
        page.locator('#checkProof').click()
        unverified()
        if lang=='ja':expect(page.locator('#proof')).to_contain_text('2時間未満')
    # An input change invalidates the timer. An old callback must not replace
    # the new result, and returning to a future-dated snapshot clears it.
    age(7199)
    upload(mock)
    expect(page.locator('#proof')).to_have_attribute('data-msg','globe.offlineMatched')
    page.locator('#trusted').fill('0x'+'5'*64)
    age(7200)
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(page.locator('#proof')).to_be_empty()
    page.locator('#trusted').fill(chosen)
    age(0)
    upload(mock)
    expect(page.locator('#proof')).to_have_attribute('data-msg','globe.offlineMatched')
    age(-1)
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    unverified('balance.stale')
    age(7201)
    upload(mock);unverified()
    page.locator('#seal summary').click()
    page.locator('#signedHead').check()
    upload(mock);unverified()
    page.locator('#accountPanel button').click()
    expect(page.locator('#account')).to_have_value('')
    assert page.evaluate('window.discovery===0 && window.calls===0')
    finish(page,issues)

def translate(page,note,original):
    source=note.locator(':scope > p[translate=no]').first
    button=note.locator('.public-translation button')
    note.locator('.public-translation summary').click()
    expect(source).to_have_text(original)
    before=page.evaluate('window.calls')
    # Simulate the local API. No downloadable language models during a test.
    page.evaluate("""()=>{window.actions=[];Object.defineProperty(window,'Translator',{
      configurable:true,value:{
        availability:async()=> 'downloadable',create:()=>{window.actions.push('forbidden')}
      }})}""")
    button.click()
    expect(note.locator('[data-unavailable]')).to_be_visible()
    expect(source).to_be_visible()
    assert page.evaluate('window.actions')==[]
    page.evaluate("""()=>Object.defineProperty(window,'Translator',{configurable:true,value:{
        availability:async()=> 'available',
        create:async opts=>({translate:async text=>{
            window.actions.push([opts.sourceLanguage,opts.targetLanguage,text]);
            return 'ترجمه <strong>test</strong>';
        },destroy(){window.actions.push('destroyed')}})
      }})""")
    select=note.locator('.public-translation select')
    select.first.select_option('ja')
    select.last.select_option('fa')
    button.click()
    expect(button).to_have_attribute('data-msg','globe.original')
    expect(source).to_be_hidden()
    expect(source).to_have_text(original)
    expect(note.locator('p[lang=fa]')).to_have_text('ترجمه <strong>test</strong>')
    expect(note.locator('p[lang=fa] strong')).to_have_count(0)
    button.click()
    expect(source).to_be_visible()
    expect(source).to_have_text(original)
    assert page.evaluate('window.actions')==[['ja','fa',original],'destroyed']
    assert page.evaluate('window.calls')==before
    note.locator('.public-translation summary').click()

def community(browser,origin,width,save):
    issues=[]
    people={}
    sentence='はじめまして。 ¿Cómo estás? سلام دنیا 0x6789 <b>CAW</b>'
    description='月のない夜 · شب · Jardín'
    for key,lang in [('amber','ja'),('indigo','es')]:
        page=fixture(browser,origin,width,issues,key)
        page.set_default_timeout(7000)
        people[key]=page
        switch(page,lang)
        navigate(page,origin,'#journal/profile')
        page.locator('#pen-name').fill(key)
        page.locator('#bio').fill(description)
        if key=='amber':
            page.locator('#portrait-file').set_input_files(HERE.parent/'dist/cawmmunity.tech/tech-hunter.webp')
            expect(page.locator('#portrait-preview img[src^="data:image/jpeg"]')).to_be_visible()
        switch(page,'fa')
        expect(page.locator('#bio')).to_have_value(description)
        fits(page,key+' profile')
        submit(page,page.locator('[data-act=profile]'),'profile')
        expect(page.locator('.person h2')).to_have_text('@'+key)
    a,b=people.values()
    navigate(a,origin,'#journal/general')
    a.locator('#ink').fill(sentence)
    a.locator('#photo-files').set_input_files(HERE.parent/'dist/cawmmunity.tech/tech-vale.webp')
    caption=a.locator('[data-caption="0"]')
    caption.fill(description)
    a.locator('#ink').evaluate('e=>e.setSelectionRange(2,6)')
    for lang in LANGUAGES:
        switch(a,lang)
        expect(a.locator('#ink')).to_have_value(sentence)
        expect(caption).to_have_value(description)
        assert a.locator('#ink').evaluate('e=>[e.selectionStart,e.selectionEnd]')==[2,6]
        fits(a,'composer '+lang)
    packet=submit(a,a.locator('[data-act=publish]'),'publish')
    assert packet['body']==sentence and packet['photos'][0]['alt']==description
    navigate(b,origin,'#journal/general')
    post=b.locator('article.note').filter(has_text=sentence).first
    expect(post.locator('.note-photos img')).to_have_attribute('alt',description)
    expect(post.locator('p b')).to_have_count(0)
    for lang in ['ja','es','fa']:
        switch(b,lang)
        expect(post.locator('p[translate=no]')).to_have_text(sentence)
        fits(b,'mixed '+lang)
    post.evaluate("e=>e.scrollIntoView({block:'center'})")
    save(b,'journal-fa')
    translate(b,post,sentence)
    for action in ['like','recaw']:
        control=post.locator('[data-act='+action+']')
        submit(b,control,action)
        expect(control).to_have_attribute('aria-pressed','true')
    opening=post.locator('a[href^="#journal/post/"]').first
    thread=opening.get_attribute('href')
    b.locator('#ink').fill('未公開 · borrador')
    opening.click()
    publish=b.locator('[data-act=publish][data-msg="post.reply"]')
    expect(publish).to_be_visible()
    expect(b.locator('#ink')).to_have_value('')
    reply='پیام عمومی 🌙 — es público'
    b.locator('#ink').fill(reply)
    switch(b,'es')
    expect(b.locator('#ink')).to_have_value(reply)
    posted=submit(b,publish,'publish')
    assert posted['body']==reply and posted['parent']==int(thread.rsplit('/',1)[1])
    response=b.locator('article.note').filter(has_text=reply).first
    expect(response).to_be_visible()
    translate(b,response,reply)
    navigate(b,origin,'#journal/general')
    expect(b.locator('#ink')).to_have_value('未公開 · borrador')
    navigate(b,origin,'#journal/u/amber')
    follow=b.locator('.person [data-act=follow]')
    submit(b,follow,'follow')
    expect(follow).to_have_attribute('aria-pressed','true')
    navigate(a,origin,'#boards/messages')
    expect(a.locator('#public-warning')).to_be_visible()
    expect(a.locator('#ink')).to_have_attribute('aria-describedby',re.compile('public-warning'))
    navigate(a,origin,'#journal/profile')
    with a.expect_download() as e:
        a.locator('[data-act=export]').click()
    record=json.loads(e.value.path().read_bytes())
    assert record['profile']['name']=='amber' and record['profile']['portrait']
    assert record['posts'][-1]['body']==sentence and record['posts'][-1]['photo_labels']==[description]
    a.locator('.exit > summary').click()
    a.locator('#confirm-name').fill('indigo')
    a.locator('[data-act=erase]').click()
    expect(a.locator('.flock-message')).to_have_attribute('data-msg','error.confirm')
    a.locator('#confirm-name').fill('amber')
    switch(a,'fa')
    expect(a.locator('#confirm-name')).to_have_value('amber')
    expect(a.locator('a[href^="/signout-with-chatgpt"]')).to_have_count(1)
    prompts=[]
    def confirm(dialog):
        prompts.append(dialog.message)
        dialog.accept()
    a.once('dialog',confirm)
    submit(a,a.locator('[data-act=erase]'),'erase')
    expect(a.locator('#pen-name')).to_have_value('')
    assert len(prompts)==1 and 'amber' in prompts[0]
    navigate(b,origin,'#journal/general')
    expect(b.locator('[data-msg="post.publish"]')).to_be_visible()
    expect(b.locator('article').filter(has_text=sentence)).to_have_count(0)
    for page in people.values():finish(page,issues)

def themes(browser,origin,width,save):
    issues=[]
    page=fixture(browser,origin,width,issues)
    page.set_default_timeout(5500)
    for index,theme in enumerate(legacy['themes']):
        lang=LANGUAGES[index%4]
        switch(page,lang)
        for path in ('','codes.html','#boards'):
            page.goto(origin+'/'+(path if path!='#boards' else '')+'?theme='+theme+('&sigil=5' if theme=='hunter' else '')+('#boards' if path=='#boards' else ''))
            expect(page.locator('html')).to_have_attribute('lang',lang)
            expect(page.locator('html')).to_have_attribute('data-theme',theme)
            image=page.locator('.reader-banner img' if path=='#boards' else '[data-scene-art]').first
            if path=='#boards':
                # The cropped background sprite is decorative. Its real heading
                # names the board. Avoid reading a landscape for every link.
                expect(image).to_have_attribute('data-scene-preset',theme)
                expect(image).to_have_attribute('alt','')
                expect(page.locator('.reader-banner :is(h1,h2)').first).to_have_text(re.compile('.+'))
            else:
                expect(image).to_have_attribute('alt',re.compile('.+'))
            image.evaluate('async el=>{await el.decode();if(!el.naturalWidth)throw Error("art")}')
            fits(page,'art '+theme)
    links=page.locator('a[data-topic]').evaluate_all('els=>els.map(a=>a.hash)')
    assert len(set(links))==len(links)>=29
    for index,path in enumerate(links):
        navigate(page,origin,path)
        if index%7==0:switch(page,LANGUAGES[index%4])
        expect(page.locator('.reader:visible .guest')).to_be_visible()
        fits(page,path)
    navigate(page,origin,'#welcome')
    for view in ['dark','light','art']:
        page.locator('#quick-mode').select_option(view)
        switch(page,'fa')
        expect(page.locator('#reading-mode')).to_have_value(view)
        fits(page,view)
        switch(page,'ja')
    finish(page,issues)

def main():
    a=argparse.ArgumentParser()
    a.add_argument('preview',type=Path)
    a.add_argument('out',type=Path)
    a.add_argument('engine',choices=['chromium','firefox','webkit'])
    a.add_argument('--widths',type=int,nargs='+',default=[390,1440])
    a.add_argument('--checks',nargs='+',default=['calculator','offline','community','themes'])
    args=a.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    events=[]
    with sync_playwright() as p:
        browser=getattr(p,args.engine).launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
        for width in args.widths:
            def save(page,name):
                if args.engine=='chromium':
                    page.screenshot(path=args.out/(name+'-'+str(width)+'.png'),caret='initial')
            with service(args.preview) as origin:
                for fn in (calculator,offline,community,themes):
                    if fn.__name__ not in args.checks: continue
                    try:
                        fn(browser,origin,width,save)
                        events.append([width,fn.__name__,'PASS'])
                    except Exception as err:
                        traceback.print_exc()
                        events.append([width,fn.__name__,'FAIL',str(err)[:320]])
                        for context in browser.contexts:
                            for page in context.pages:
                                try:save(page,'issue-'+fn.__name__)
                                except Exception:pass
                            context.close()
                    print(events[-1],flush=True)
        (args.out/'flow.json').write_text(json.dumps(dict(engine=args.engine,version=browser.version,events=events),indent=2)+'\n')
        browser.close()
    assert events and all(row[2]=='PASS' for row in events)

if __name__=='__main__':main()
