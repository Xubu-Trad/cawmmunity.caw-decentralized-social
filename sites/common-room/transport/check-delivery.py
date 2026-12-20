"""Check both public homepages. No API, sign-in, cookies, challenge execution or raw content storage.

Python 3.10+. Run with a fresh report filename. The optional second argument
is the path of the separately trusted published build manifest for another version.
An unfamiliar loader or page fails the check. No network fetch of the loader target.
"""
import base64, datetime as dt, email.utils, hashlib, http.client, json, re, sys
from pathlib import Path

ORIGINAL = {
    "tech": "69db1a88fadc0c6535d915be517dd44e59a5698503e07d6df077c6a133d8d06a",
    "codes": "d6a647b31a8f90b3619fc2069ec576ae4eed225be0899c177affd189bdfc67dc",
}
# Matches exactly the reviewed 1,114-byte bootstrap, including the complete same-origin
# path and query key. Verify both Ray positions and the timestamp before normalizing.
BOOT = "69dd8893936a4d122ab9539efcddaa035fe04cda961ccc480c7a2a75b6d07d64"
PARAMS = re.compile(rb"window\.__CF\$cv\$params=\{r:'([0-9a-f]{16})',t:'([A-Za-z0-9+/]{14}==)'\};")
def sha(b):
    return hashlib.sha256(b).hexdigest()

def targets(args):
    if len(args)==2:
        return ORIGINAL
    if len(args)!=3:
        raise SystemExit("report.json [trusted-build.json]")
    obj=json.loads(Path(args[2]).read_text(encoding="utf-8"))
    values={k:obj["builds"][k]["files"]["public/index.html"] for k in ORIGINAL}
    if not all(re.fullmatch("[a-f0-9]{64}",v) for v in values.values()):
        raise ValueError("Invalid reference hash")
    return values

def inspect(body,headers,expected):
    raw_match=sha(body)==expected
    out={"rawDocumentMatch":raw_match,"expectedDocument":expected,"bytes":len(body),
         "providerHeader":headers.get("server","").lower()=="cloudflare","recognized":False}
    if raw_match:
        page=body
        out["addedBytes"]=0
    else:
        insertion=re.search(rb"<script>[^<]+</script>(?=</body>)",body)
        if not insertion:
            return out
        page=body[:insertion.start()]+body[insertion.end():]
        script=insertion[0]
        out["addedBytes"]=len(script)
    out["documentAfterSeparationMatches"]=sha(page)==expected
    if not out["documentAfterSeparationMatches"]:
        return out
    meta=re.search(rb'<meta http-equiv="Content-Security-Policy" content="([^"]+)"',page,re.I)
    header=headers.get("content-security-policy","")
    out["policyMatches"]=bool(meta and header==meta[1].decode()+"; frame-ancestors 'none'; object-src 'none'")
    out["onlySelfScripts"]=("script-src 'self'" in [v.strip() for v in header.split(";")]
                            and "script-src-elem" not in header and "unsafe-inline" not in header)
    policy=out["policyMatches"] and out["onlySelfScripts"]
    if raw_match:
        out["recognized"]=policy
        return out
    m=PARAMS.search(script)
    if not m:
        return out
    out["queryBoundToResponse"]=script.count(b"/cdn-cgi/challenge-platform/scripts/jsd/main.js?ray="+m[1]+b"'")==1
    if not out["queryBoundToResponse"] or script.count(m[1])!=2 or script.count(m[2])!=1:
        return out
    normalized=script.replace(m[1],b"RAY").replace(m[2],b"TIME")
    out["loaderDigest"]=sha(normalized)
    out["reviewedCode"]=len(script)==1114 and out["loaderDigest"]==BOOT
    out["requestMetadataMatches"]=headers.get("cf-ray","").partition("-")[0]==m[1].decode()
    timebytes=base64.b64decode(m[2],validate=True)
    response_time=email.utils.parsedate_to_datetime(headers["date"]).timestamp()
    out["timestampMatches"]=bool(re.fullmatch(rb"\d{10}",timebytes) and
                        base64.b64encode(timebytes)==m[2] and abs(int(timebytes)-response_time)<=3)
    out["recognized"]=all((out["providerHeader"],out["reviewedCode"],policy,
                           out["requestMetadataMatches"],out["timestampMatches"]))
    return out

def get(site,expected):
    if site not in ORIGINAL:
        raise ValueError("Unknown site")
    host="cawmmunity."+site
    conn=http.client.HTTPSConnection(host,timeout=30)
    try:
        conn.request("GET","/",headers={"Accept-Encoding":"identity","Cache-Control":"no-cache"})
        r=conn.getresponse()
        data=r.read(1_000_000)
        if r.status!=200 or not 0<len(data)<1_000_000 or r.getheader("Content-Encoding","identity")!="identity":
            raise ValueError("Unexpected response")
        headers={k:r.getheader(k,"") for k in ("server","cf-ray","date","content-security-policy")}
        return inspect(data,headers,expected)
    finally:
        conn.close()
def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()

if __name__=="__main__":
    reference=targets(sys.argv)
    report=Path(sys.argv[1])
    if report.exists():
        raise SystemExit("Choose a new output path")
    rows=[]
    for sample in (1,2,3):
        for site,ref in reference.items():
            try:
                result=get(site,ref)
            except Exception as error:
                result={"recognized":False,"errorClass":type(error).__name__}
            rows.append(dict(utc=now(),sample=sample,site=site,**result))
    with report.open("x",encoding="utf8") as out:
        json.dump(rows,out,indent=2)
    print("Saved document exact",sum(v.get("rawDocumentMatch",False) for v in rows),
          "of",len(rows),"recognized delivery",sum(v["recognized"] for v in rows))
    if not all(v["recognized"] for v in rows):
        raise SystemExit("Delivery changed or unavailable. Check flags. Do not approve by updating hashes automatically.")
