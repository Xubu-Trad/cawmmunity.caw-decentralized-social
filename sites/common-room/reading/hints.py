"""Reading 17.1. Exercise actual pages with a controlled, inert local language adapter."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'tests'))
from runroom import *

out=outdir(sys.argv[3]);report=[]
adapter="""(()=>{
 const log=window.calls=[];
 const packs=window.packs={};
 class T{
   static async availability({sourceLanguage:s,targetLanguage:t}){return packs[s+'>'+t]||'available'}
   static async create({sourceLanguage:s,targetLanguage:t}){
     log.push(['create',s,t,navigator.userActivation?.isActive]);
     packs[s+'>'+t]='available';
     return {translate:async (text)=>{
       log.push(['translate',s,t]);
       return 'sample '+s+' → '+t+' <img src="x"> '+text;
     },destroy:()=>{}};
   }
 }
 class D{
   static async availability(){return window.failDetect?'available':'unavailable'}
   static async create(){throw Error('simulated unavailable detector')}
 }
 Object.defineProperty(window,'Translator',{value:T,configurable:true});
 Object.defineProperty(window,'LanguageDetector',{value:D,configurable:true});
 window.mount=(text)=>{
   document.getElementById('sample')?.remove();
   const n=document.createElement('article'),p=document.createElement('p');
   n.className='note';n.dataset.note='local';n.id='sample';
   p.className='note-copy';p.textContent=text;
   n.append(p);document.body.prepend(n);
   cawPublicReading.register(p,text);
 };
})();"""
def run(b,engine,w,h,base):
    errors=[];requests=[]
    ctx,p=fresh(b,engine,w,h,base,errors,network=requests)
    row={'engine':engine,'screen':[w,h],'version':b.version,'checks':[],'pass':False,
         'method':'Loopback only. Fictional text and test adapter. No downloaded models or production data.'}
    report.append(row)
    def check(ok,name):
        assert ok,name
        row['checks'].append(name)
    def mount(text):
        p.evaluate("s=>mount(s)",text)
    def ready(lang):
        until(p,"lang=>document.querySelector('#sample .r-output')?.innerText.startsWith('sample '+lang+' → '+cawLanguage.language)",arg=lang)
    def select(id):
        p.select_option('#source-default',id)
    try:
        p.add_init_script(adapter)
        initial(p,base,'ja')
        p.click('#gate .choose-language')
        p.locator('.language-tools summary').click()
        check(p.locator('#source-default option').count()==29 and p.input_value('#source-default')=='','28 other languages and Automatic')
        check(p.locator('#source-default option[value=ja]').count()==0,'No target as source')
        select('es')
        until(p,"document.querySelector('.pack-status').textContent===cawLanguage.message('r.ready')")
        check(p.evaluate("!calls.length"),'Available status did not create a model')
        check(p.evaluate("document.documentElement.scrollWidth<=innerWidth+1 && document.querySelector('.language-tools').scrollWidth<=document.querySelector('.language-tools').clientWidth+1"),'No menu overflow')
        p.locator('.language-tools').scroll_into_view_if_needed()
        shot(p,out,engine+'-options')
        p.keyboard.press('Escape')
        mount('Quasar');ready('es')
        check(p.locator('#sample img').count()==0,'Ambiguous text uses choice as plain text')
        mount('How are the crows learning to navigate?');ready('en')
        check(p.locator('#sample .note-copy').text_content().startswith('How are'),'Language cues outrank fallback and preserve original')
        p.evaluate('window.failDetect=true')
        mount('من این موضوع را اینجا خواندم');ready('fa')
        check(True,'Detector failure retains on-device path')
        p.evaluate("window.packs['en>ja']='downloadable';window.calls.length=0")
        mount('When will the next archive be ready?')
        p.locator('#sample .r-translator').wait_for(state='attached')
        check(p.evaluate('!calls.length'),'No model download without explicit gesture')
        # The selection can change between opening the details and clicking.
        p.locator('#sample summary').click(force=True)
        p.select_option('#sample select','fr')
        p.locator('#sample button[data-msg="r.download"]').click(force=True)
        ready('fr')
        check(p.evaluate("calls[0][1]==='fr' && !calls.some(x=>x[1]==='en')"),'Explicit per-message action honours the changed source')
        p.click('#gate .choose-language')
        select('en')
        p.locator('.request-pack').wait_for()
        check(p.evaluate("!calls.some(x=>x[1]==='en')"),'Source preference alone does not download a pack')
        p.locator('.request-pack').click()
        until(p,"document.querySelector('.pack-status').textContent===cawLanguage.message('r.ready')")
        ready('en')
        check(p.evaluate("calls.find(x=>x[0]==='create' && x[1]==='en')[3]!==false"),'Language-pack action under direct activation')
        p.keyboard.press('Escape')
        p.reload(wait_until='domcontentloaded')
        p.locator('#source-default').wait_for(state='attached')
        check(p.input_value('#source-default')=='en','Fallback restored with reader preference')
        mount('Orion');ready('en')
        p.evaluate("cawLanguage.switchTo('es',true)")
        until(p,"document.querySelector('#sample .r-translator')!==null")
        check(p.input_value('#source-default')=='' and not p.locator('#sample .r-output').count(),'Reading languages do not share a fallback')
        p.evaluate("window.packs['fr>es']='unavailable'")
        p.click('#gate .choose-language')
        p.locator('.language-tools summary').click()
        select('fr')
        until(p,"document.querySelector('.pack-status').textContent===cawLanguage.message('r.unsupported')")
        check(p.locator('.request-pack').is_hidden(),'Unavailable pair cannot trigger a model')
        select('')
        p.keyboard.press('Escape')
        p.evaluate("window.calls.length=0")
        problems=p.evaluate("""async ()=>{
          const bad=[];
          for(const [id] of cawLocales){
            cawLanguage.switchTo(id,true);
            await Promise.resolve();
            const expected=cawPhrases[id],other=cawPhrases[id==='en'?'ja':'en'];
            const ui=['device','automatic','fallback','unsupported','ready','preparing'];
            if(!ui.every(k=>{let v=cawLanguage.message('r.'+k);return v&&v!=='r.'+k}))bad.push([id,'UI']);
            if(expected.length!==38)bad.push([id,'length']);
            for(let i=26;i<38;i++){
              mount('🐦 '+other[i]+' 💚!');
              await Promise.resolve();
              const value=document.querySelector('#sample .r-output')?.textContent;
              if(value!=='🐦 '+expected[i]+' 💚!')bad.push([id,i]);
              document.querySelector('#sample').remove();
            }
          }
          return bad;
        }""")
        check(not problems,'All 348 complete messages, emoji, 29 reading languages '+str(problems[:4]))
        check(p.evaluate('!calls.length'),'Phrase lookup needs no translator')
        check(p.evaluate("!Object.values(localStorage).some(v=>/Quasar|Orion|When will/.test(v))"),'No public text in preferences')
        check(not errors and not [x for x in requests if x[0]!='GET' or x[1].startswith('/api/')],'No network escape, account read, write or page errors')
        row['pass']=True
    except Exception:
        print(engine,row['checks'][-3:],errors,p.evaluate("window.calls?.slice(-3)"),flush=True)
        shot(p,out,engine+'-failure')
        raise
    finally:
        print(engine,len(row['checks']),row['pass'],flush=True)
        write(out,'hints',report)
        ctx.close()
with sync_playwright() as pw:
    for engine,w,h in [('chromium',1440,900),('webkit',390,844),('firefox',820,1180)]:
        if sys.argv[4:] and engine not in sys.argv[4:]:continue
        with start(sys.argv[1],sys.argv[2],'tech') as base,browser(pw,engine) as b:run(b,engine,w,h,base)
