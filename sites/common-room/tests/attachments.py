"""Loopback-only attachment checks with synthetic identities and artificial files."""
from runroom import *
out=outdir(sys.argv[3]);rows=[]
def run(b,engine,base,w,h):
    errors=[];network=[]
    results=[]
    ctx,p=fresh(b,engine,w,h,base,errors,network=network,auth=True)
    def check(a,key):
        assert a,(engine,key)
        results.append(key)
    def media(selector,name,mime,body):
        p.locator(selector).set_input_files({'name':name,'mimeType':mime,'buffer':body})
    def composer():
        pen=p.locator('#ink');pen.wait_for(state='attached')
        if not pen.is_visible():p.locator('.lf-expand-desk').first.click()
        pen.wait_for()
    def post(message,body):
        composer()
        n=len(network)
        p.fill('#ink',message)
        media('#photo-files','test.png','image/png',body)
        p.locator('.photo-draft img').first.wait_for(state='attached')
        check(not any(r[0]!='GET' for r in network[n:]),'No write during preview')
        p.locator('[data-caption]').first.fill('Two colors')
        with p.expect_response(lambda r:r.url.startswith(base+'api/flock') and r.request.method=='POST') as resp:
            p.click('[data-act=publish]')
        check(resp.value.ok,'Published a sanitized local attachment')
        art=p.locator('article.note').filter(has_text=message).first
        art.wait_for(state='attached')
        src=art.locator('img[src^="/api/photo/"]').first.get_attribute('src')
        check(src.startswith('/api/photo/') and src.endswith('/0'),'Same-origin photo ID')
        details=p.evaluate("""async src=>{
            const res=await fetch(src,{credentials:'omit'}),buf=new Uint8Array(await res.arrayBuffer());
            const jpeg=buf[0]===255&&buf[1]===216&&buf.at(-2)===255&&buf.at(-1)===217;
            return [res.status,res.headers.get('content-type'),res.headers.get('x-content-type-options'),
             jpeg,new TextDecoder().decode(buf).includes('fixture-only-removed')];
        }""",src)
        check(details==[200,'image/jpeg','nosniff',True,False],['JPEG, metadata stripped & nosniff',details])
        return art.get_attribute('data-note')
    try:
        initial(p,base,'en','#journal/profile')
        p.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
        p.get_by_text('nightferry',exact=True).click();p.click('[data-local-continue]')
        p.locator('#pen-name').wait_for()
        n=len(network)
        media('#portrait-file','test.png','image/png',png(18000,1))
        p.locator('[data-msg="error.choose"]').first.wait_for(state='attached')
        check(not p.locator('#portrait-preview img[src^="data:"]').count(),'Reject oversized portrait')
        media('#portrait-file','ok.png','image/png',png(320,240))
        until(p,"()=>document.querySelector('#portrait-preview img')?.naturalWidth===192")
        check(p.locator('#portrait-preview img').evaluate("i=>i.naturalHeight===192 && !atob(i.src.split(',')[1]).includes('fixture-only-removed')"),'Square profile preview with metadata removed')
        check(not any(r[0]!='GET' for r in network[n:]),'Preview stays on the device before saving')
        p.goto(base+'#boards/feed')
        composer()
        media('#photo-files','wrong.png','image/png',b'<svg/>')
        p.locator('.image-status[data-msg="watch.invalidMedia"]').wait_for(state='attached')
        check(p.locator('.image-status').get_attribute('data-msg')!='watch.ready' and not p.locator('.photo-draft').count(),'Reject document labeled image')
        postid=post('Two lights',png(1400,200))
        p.goto(base+'#journal/post/'+postid)
        post('West window',png(200,1400))
        check(p.locator('article.note img[src^="/api/photo/"]').count()==2,'Opening post and reply kept their own media')
        check(not errors,'No runtime or network errors')
        rows.append(dict(browser=engine,version=b.version,checks=results))
        print(engine,len(results),flush=True)
    except Exception:
        print(results[-2:],errors,flush=True)
        shot(p,out,engine+'-failure')
        raise
    finally:ctx.close();write(out,'attachments',rows)
with sync_playwright() as pw:
    for engine,w,h in [('chromium',1440,900),('webkit',390,844),('firefox',820,1180)]:
        if sys.argv[4:] and engine not in sys.argv[4:]:continue
        with start(sys.argv[1],sys.argv[2],'tech') as base,browser(pw,engine) as b:run(b,engine,base,w,h)
