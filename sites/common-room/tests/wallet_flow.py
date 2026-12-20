"""Three independent browser runs of local simulation. No chain or injected wallets."""
from runroom import *
out=outdir(sys.argv[3])
report=[]
def run(base,b,engine,w,h):
    errors=[];requests=[]
    info={'engine':engine,'version':b.version,'screen':[w,h],'checks':[],'ok':False};report.append(info)
    def check(cond,name):
        assert cond,name
        info['checks'].append(name)
    ctx,p=fresh(b,engine,w,h,base,errors,allow_downloads=True,network=requests)
    def click(action):
        p.locator('#trial [data-do="'+action+'"]').first.click()
    def stage(act,body=None):
        click(act)
        if body!=None:
            if act=='transfer':p.select_option('#coin-value',body)
            else:p.locator('#coin-value').fill(body)
            click('preview')
        p.locator('#trial [data-do=confirm]').wait_for()
    def act(kind,v=None):
        stage(kind,v)
        check('tCAW' in p.inner_text('#trial .coin-receipt'),'Review cost before '+kind)
        click('confirm')
        check('Completed' in p.inner_text('#trial .coin-alert'),'Completed '+kind)
    def export():
        with p.expect_download(timeout=13000) as event:click('export')
        d=event.value;obj=d.path().read_bytes()
        assert d.suggested_filename=='caw-practice.json'
        d.delete();return obj
    def restore(data):
        click('restore')
        p.set_input_files('#coin-file',{'name':'state.json','mimeType':'application/json','buffer':data})
    try:
        initial(p,base)
        p.click('#seal summary');p.click('#seal a[href="#wallet"]')
        p.locator('#trial[open]').wait_for()
        check('Simulation only' in p.inner_text('#trial-note'),'Visible simulation boundary')
        check('2,000,000,000,000' in p.inner_text('#trial .coin-amount'),'Fictional grant')
        startcount=len(requests)
        act('register','nightjar')
        stage('deposit','80000');click('cancel')
        check('0 tCAW' in p.inner_text('.coin-account .coin-row:nth-child(2)'),'Preview cancellation has no effect')
        act('deposit','80000');act('stake','100')
        click('withdraw');p.fill('#coin-value','79900.000000000000000001');click('preview')
        check('Insufficient' in p.inner_text('#trial .coin-alert') and not p.locator('[data-do=confirm]').count(),'Deny overspend of one smallest unit')
        click('cancel')
        example='The lantern is lit. 月 <em>test</em> #CAW'
        act('publish',example)
        check(p.locator('.coin-text').first.inner_text()==example and not p.locator('.coin-text em').count(),'User text stays inert')
        click('actor-B')
        act('like');act('recaw');act('follow')
        click('actor-A')
        check('106,700 tCAW' in p.inner_text('#trial .coin-account'),'Direct and pooled earnings have arrived once')
        shot(p,out,engine+'-balance')
        stage('transfer','B')
        check('106,700' in p.inner_text('.coin-receipt'),'The handoff shows the name balance')
        shot(p,out,engine+'-transfer')
        click('confirm')
        check(not p.locator('#coin-name').count(),'The former practice owner no longer has that name')
        click('actor-B');p.select_option('#coin-name','nightjar')
        check('106,700' in p.inner_text('.coin-account') and '100 tCAW' in p.inner_text('.coin-account'),'Available funds and stake moved with the name')
        check(p.locator('.coin-note').first.locator('.coin-row bdi').all_text_contents()==['Wallet A','Wallet B'],'Writer A, owner B')
        act('unstake','100')
        act('withdraw','106800')
        check('0 tCAW' in p.inner_text('.coin-account .coin-row:nth-child(2)'),'Unstake, then withdraw all')
        raw=export();rows=json.loads(raw)
        assert rows[0]=='caw.practice.actions/1'
        check(len(rows[1])==17,'Only the 17 local actions are exported')
        stale=rows[1][:]
        stale[-1]=['withdraw','A','nightjar',1,'1']
        for data in (b'{}',raw+b' ',json.dumps([rows[0],stale],ensure_ascii=False,separators=(',',':')).encode()):
            restore(data)
            p.locator('.coin-alert').get_by_text('History could not be read.',exact=False).wait_for()
            click('cancel')
            check(raw==export(),'Rejected import keeps the existing actions')
        check(not [path for method,path in requests[startcount:] if path.startswith('/api/') or method!='GET'],'Wallet did not send an API request or write')
        check(p.evaluate("()=>[localStorage,sessionStorage].every(s=>!JSON.stringify(s).includes('lantern is lit'))"),'Practice text absent from browser storage')
        click('close')
        p.locator('#trial').wait_for(state='hidden')
        check(not p.url.endswith('#wallet'),'Escape or close returns to the site')
        assert not errors,errors
        ctx.close()
        errors=[];ctx,p=fresh(b,engine,w,h,base,errors,allow_downloads=True)
        initial(p,base,ext='#wallet')
        p.locator('#trial[open]').wait_for()
        check(len(json.loads(export())[1])==7,'Separate profile has only the seven fictional seed events')
        restore(raw);click('confirm')
        check(raw==export(),'Recovery in a fresh context reproduces all actions')
        click('actor-B');p.select_option('#coin-name','nightjar')
        check(p.locator('.coin-note').first.locator('.coin-row bdi').all_text_contents()==['Wallet A','Wallet B'],'Recovery preserves author and new owner')
        p.locator('.coin-log summary').click()
        p.locator('.coin-log .coin-receipt').first.wait_for()
        check(p.locator('.coin-log .coin-receipt').count()==17,'Visible complete history')
        p.keyboard.press('Escape');p.locator('#trial').wait_for(state='hidden')
        check(not errors,'No browser errors')
        info['ok']=True
    except Exception:
        print(engine,info['checks'][-2:],errors,flush=True)
        try:
            print(p.inner_text('#trial')[:440]);shot(p,out,engine+'-failure')
        except Exception:pass
        raise
    finally:
        print(engine,len(info['checks']),info['ok'],flush=True)
        ctx.close();write(out,'wallet',report)
with sync_playwright() as pw,start(sys.argv[1],sys.argv[2],'tech') as base:
    for engine,w,h in [('chromium',1440,900),('webkit',390,844),('firefox',820,1180)]:
        if sys.argv[4:] and engine not in sys.argv[4:]:continue
        with browser(pw,engine) as b:run(base,b,engine,w,h)
