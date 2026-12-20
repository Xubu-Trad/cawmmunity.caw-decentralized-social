"""Diagnose, never waive, a mismatch reported by delivery.py.
Does not execute a script, follow a link, set cookies, or write raw pages.
Run with a local rebuilt pair and a new report path.
"""
import datetime,hashlib,http.client,json,re,sys
from pathlib import Path
pair=Path(sys.argv[1])
report=Path(sys.argv[2])
assert not report.exists()
manifest=json.loads(Path(__file__).with_name("build-172.json").read_text(encoding="utf-8"))
rows=[]
digest=lambda b:hashlib.sha256(b).hexdigest()
for site in ("codes","tech"):
    host="cawmmunity."+site
    expected=(pair/host/"public"/"index.html").read_bytes()
    assert digest(expected)==manifest["builds"][site]["files"]["public/index.html"]
    assert expected.count(b"</body>")==1
    offset=expected.index(b"</body>")
    policy=re.search(rb'<meta http-equiv="Content-Security-Policy" content="([^"]+)"',expected,re.I)
    assert policy
    for n in range(2):
        c=http.client.HTTPSConnection(host,timeout=40)
        try:
            c.request("GET","/",headers={"Accept-Encoding":"identity","Cache-Control":"no-cache"})
            r=c.getresponse()
            actual=r.read(1_000_000)
            assert r.status==200 and 0<len(actual)<1_000_000
            assert r.getheader("Content-Encoding","identity")=="identity"
            increase=len(actual)-len(expected)
            before=actual[:offset]==expected[:offset]
            after=actual[offset+increase:]==expected[offset:]
            extra=actual[offset:offset+increase] if before and after and increase>0 else b""
            observed=(r.getheader("Content-Security-Policy") or "")
            worker=policy[1].decode("utf-8")+"; frame-ancestors 'none'; object-src 'none'"
            rows.append(dict(host=host,sample=n+1,rawMatch=actual==expected,
                 savedSha256=digest(expected),responseSha256=digest(actual),
                 originalPrefix=before,originalSuffix=after,byteDelta=increase,
                 oneInlineScript=bool(re.fullmatch(rb"<script>.*?</script>",extra,re.S))
                             and extra.count(b"<script")==1 and extra.count(b"</script>")==1,
                 challengePath=b"/cdn-cgi/challenge-platform/" in extra,
                 challengeParameterName=b"__CF$cv$params" in extra,
                 originalPolicyHeader=observed==worker,
                 inlineAllowed="'unsafe-inline'" in observed or "'unsafe-eval'" in observed,
                 stamp=manifest["after"].encode("utf-8") in actual,
                 timeUTC=datetime.datetime.now(datetime.timezone.utc).isoformat()))
        finally:c.close()
with report.open("x",encoding="utf-8") as target:
    json.dump(rows,target,ensure_ascii=False,indent=2)
    target.write("\n")
print("Raw matches",sum(r["rawMatch"] for r in rows),"of",len(rows))
print("Read the report. The presence of a marker is not proof of the added script's source, safety or execution.")
