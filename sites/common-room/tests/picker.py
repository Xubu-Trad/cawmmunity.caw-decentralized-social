from runroom import *
with sync_playwright() as pw, browser(pw,'webkit') as b:
    for label in ('local','live','direct'):
        if label=='local':url='about:blank'
        else:url='https://cawmmunity.tech/'
        ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,service_workers='block')
        ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) and r.request.method=='GET' and '/api/' not in r.request.url else r.abort())
        p=ctx.new_page()
        if label=='direct':ctx.route('https://cawmmunity.tech/',lambda r:r.fulfill(content_type='text/html',body='<p>Blank picker test</p>'))
        p.goto(url,wait_until='domcontentloaded')
        p.evaluate("""()=>{
            const f=document.createElement('input');f.type='file';f.id='synthetic-picker-test';document.body.append(f);
        }""")
        for state in ['normal','offline','network-denied']:
            ctx.set_offline(state=='offline')
            if state=='network-denied':
                ctx.route("https://**/*",lambda r:r.abort())
            f=p.locator('#synthetic-picker-test')
            f.set_input_files({'name':'test.json','mimeType':'application/json','buffer':b'{"dummy":true}'})
            got=f.evaluate("""async n=>{
                async function check(f){
                    const r={size:f.size};
                    for(const [key,fn] of Object.entries({
                      array:()=>f.arrayBuffer(),text:()=>f.text(),stream:()=>new Response(f.stream()).arrayBuffer(),
                      reader:()=>new Promise((res,rej)=>{let l=new FileReader();l.onload=()=>res(l.result);l.onerror=()=>rej(l.error);l.readAsArrayBuffer(f)})})){
                        try{const v=await fn();r[key]=typeof v==='string'?v.length:v.byteLength}catch(e){r[key]=e.name}
                    }return r
                }
                return [navigator.onLine,await check(n.files[0]),await check(new File(['abcd'],'test.json'))]}""")
            print(label,state,got,flush=True)
        ctx.close()
