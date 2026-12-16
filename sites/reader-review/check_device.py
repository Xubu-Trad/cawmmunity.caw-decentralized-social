"""Local check of the blank device report. No invented device results are exported."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import os,json,sys,re
from hashlib import sha256
path=Path(sys.argv[1]).resolve()
result=Path(sys.argv[2]).resolve()
assert not result.exists() and path.is_file()
release=json.loads(path.read_text().split('const release=',1)[1].split(', $=id=>',1)[0])
assert re.fullmatch(r'[0-9a-f]{40}',release['github'])
with sync_playwright() as p, TemporaryDirectory() as scratch:
 seen=[]
 for engine in ['chromium','firefox','webkit']:
    browser=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
    for w in [320,390,1440]:
        issues=[]
        page=browser.new_page(viewport={'width':w,'height':860},offline=engine!='webkit')
        page.route(re.compile(r'^(https?|wss?)://'),lambda r:r.abort())
        page.set_default_timeout(8500)
        page.on('pageerror',lambda e:issues.append(str(e)[:160]))
        page.on('request',lambda r:issues.append('nonlocal') if r.url.startswith(('http:','https:')) else None)
        page.goto(path.as_uri())
        assert page.evaluate("()=>{const ids=[...document.querySelectorAll('[id]')].map(x=>x.id);return ids.length===new Set(ids).size}")
        assert page.get_by_role('textbox',name='Browser version',exact=True).count()==1
        assert page.get_by_role('combobox',name='Check the copy',exact=True).count()==1
        for opt,name,num,count in [(0,'codes','First site',10),(1,'tech','Paired',11),(2,'codes','Paired',10),(3,'tech','First site',11)]:
            page.locator('#build').select_option(str(opt))
            copy=release['compatibility'][name] if opt in (0,3) else release['domains'][name][0]
            assert copy['version'] is None and copy['label']==num and page.locator('#source').text_content()==copy['source']
            assert page.locator('#worker').text_content()==copy['worker']
            assert page.locator('article:visible').count()==count
            assert page.locator('#t-continue').is_visible() and page.locator('#t-locked').is_visible()
            if name=='tech':
                prompt=page.locator('#t-money').inner_text()
                assert '۴۱۰۰۰٫۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۱' in prompt and '41000,000000000000000001' in prompt
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.locator('#voice').select_option('INCOMPLETE')
        page.locator('#n-voice').fill('test only')
        page.locator('#save').click()
        assert 'Complete the device' in page.locator('#note').text_content()
        page.locator('#lang').select_option('es')
        assert page.locator('#voice').input_value()=='NOT_RUN'
        page.locator('#lang').select_option('en')
        assert page.locator('#voice').input_value()=='INCOMPLETE' and page.locator('#n-voice').input_value()=='test only'
        page.locator('#lang').select_option('ja')
        with page.expect_download() as dl:
            page.locator('#save').click()
        blank=Path(scratch)/'blank.json'
        dl.value.save_as(blank)
        data=json.loads(blank.read_bytes())
        assert not data['grantsApproval'] and data['environment']['device']=='unknown' and data['environment']['lang']=='ja'
        assert data['heldVersion'] is None and data['variant']=='First site' and len(data['rows'])==11 and all(row['result']=='NOT_RUN' and not row['note'] for row in data['rows'])
        assert data['candidate']==release['candidate'] and data['first']==release['first']
        assert data['inventory']==release['compatibility']['tech']['inventory']
        assert 'reader6-' in dl.value.suggested_filename and data['format']=='caw-reading-device-observation/2'
        assert not page.locator('option[value=live]').count()
        for device in ('iPhone','Mac','Android'):
            page.locator('#device').select_option(device)
            assert page.locator('#version').input_value()==''
            assert page.locator('#continue').input_value()=='NOT_RUN'
            page.locator('#version').fill('test '+device)
            page.locator('#continue').select_option('INCOMPLETE')
            page.locator('#n-continue').fill('test only '+device)
        page.locator('#device').select_option('Mac')
        assert page.locator('#version').input_value()=='test Mac'
        assert page.locator('#n-continue').input_value()=='test only Mac'
        page.locator('#setting').select_option('local')
        assert page.locator('#version').input_value()=='' and page.locator('#n-continue').input_value()==''
        page.locator('#os').fill('test OS')
        page.locator('#version').fill('test browser')
        page.locator('#day').fill('2026-12-15')
        page.locator('#size').fill(str(w)+'x860')
        page.locator('#identity').select_option('INCOMPLETE')
        page.locator('#save').click()
        assert 'Add the steps' in page.locator('#note').text_content()
        page.locator('#n-identity').fill('Synthetic. No physical device.')
        with page.expect_download() as dl:
            page.locator('#save').click()
        filled=Path(scratch)/('test-'+engine+'-'+str(w)+'.json')
        dl.value.save_as(filled)
        data=json.loads(filled.read_bytes())
        assert data['environment']['version']=='test browser' and not data['grantsApproval']
        assert data['environment']['os']=='test OS' and data['environment']['setting']=='local'
        assert [x for x in data['rows'] if x['result']!='NOT_RUN']==[dict(test='identity',result='INCOMPLETE',note='Synthetic. No physical device.')]
        assert not issues,issues
        seen.append([engine,w,4,'PASS_WITHIN_SCOPE'])
        print(seen[-1],flush=True)
        page.close()
    browser.close()
 result.write_text(json.dumps(dict(form=seen,sha256=sha256(path.read_bytes()).hexdigest(),
   physicalSafari='NOT_RUN',voiceOver='NOT_RUN',physicalAndroid='NOT_RUN',talkBack='NOT_RUN'),indent=2)+'\n')
