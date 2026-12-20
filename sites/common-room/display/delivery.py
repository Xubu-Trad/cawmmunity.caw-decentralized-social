"""Check Reading 17.2 on the two public HTTPS origins without cookies or credentials.
No application API calls. The partner link and www checks never follow redirects.
"""
from pathlib import Path
import datetime,hashlib,http.client,json,re,sys,time

manifest=json.loads(Path(__file__).with_name("build-172.json").read_text(encoding="utf-8"))
report={"reading":manifest["after"],"observed":{}}
out=Path(sys.argv[1])
assert not out.exists()
def get(host,path):
    for attempt in range(3):
        c=http.client.HTTPSConnection(host,timeout=35)
        try:
            c.request("GET",path,headers={"Accept-Encoding":"identity","Cache-Control":"no-cache"})
            r=c.getresponse()
            data=r.read(6_000_000)
            if r.status>=500 and attempt<2:
                time.sleep(2)
                continue
            return r,data
        except (OSError,http.client.HTTPException):
            if attempt==2:raise
            time.sleep(2)
        finally:c.close()

bad=[]
for site,other in (("codes","tech"),("tech","codes")):
    host="cawmmunity."+site
    row={"files":{},"links":{}}
    files=manifest["builds"][site]["files"]
    report["observed"][host]=row
    for n in ("index.html","reading.js","reading.css","room.js","room.css","i18n.js","practice.js","wallet.js"):
        path="/" if n=="index.html" else "/"+n
        r,data=get(host,path)
        expected=files["public/"+n]
        digest=hashlib.sha256(data).hexdigest()
        mime=r.getheader("Content-Type","").split(";")[0]
        checks=dict(status=r.status,sha256=digest,match=expected==digest,mime=mime,
            noStore="no-store" in r.getheader("Cache-Control",""),
            noSniff=r.getheader("X-Content-Type-Options","").lower()=="nosniff")
        if path=="/":
            checks["label"]=manifest["after"].encode("utf8") in data
            checks["frameDenied"]=r.getheader("X-Frame-Options","").upper()=="DENY"
            checks["scriptPolicy"]="script-src" in r.getheader("Content-Security-Policy","")
        row["files"][path]=checks
        if not (r.status==200 and all(v for v in checks.values())):bad.append([host,path])
    query="?theme=xubu"
    for domain,route,destination in ((host,"/"+other+".html","cawmmunity."+other),("www."+host,"/",host)):
        r,data=get(domain,route+query)
        expected="https://"+destination+"/"+query
        ok=r.status in (301,302,307,308) and r.getheader("Location")==expected
        row["links"][domain+route]={"status":r.status,"expected":expected,"match":ok}
        if not ok:bad.append([domain,route])
    print(host,len(row["files"]),len(row["links"]),flush=True)
report["failed"]=bad
report["utc"]=datetime.datetime.now(datetime.timezone.utc).isoformat()
out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
assert not bad,bad
