"""Read-only integration test. Start a new offline browser context for every trial.
No site, wallet, identity, external network, fallback transport or signing.
"""
from base64 import b64encode
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from playwright.sync_api import sync_playwright

ROOT = "0xa4cb583923cb4b874ae620fe14220784a29efe0549e10048b964293deb7cb9ee"
BLOCK = "0x2686d4621bcd4810dd53840f6cc31867837f2ffc94ca1d31cb0fef34a88a0912"
BEFORE = "0xf2e4b830af0f115c0f5d5572ac8a4494633eee51184725926a508fd0ddbecef4"
AFTER = "0x870ce576e058177b5e364c6d16c3d135cb487e03cf4158d1bc37a24bdaa2dc91"
OBSERVED = 1797737700
EXPIRES = 1797740400
SELECTIONS = {
    0: ("0xa6ffbc2d02e42db40867f2568457cbbd8607001961fec3b58800317872ca12b6", 3),
    6: ("0xdf143e4256ae5a9906d6a58f2586d6325ceffe4a2699edc3ce0d0f2bc173d7f4", 3),
    38: ("0xe0ea70d3dcdc909d14ca732ad4c083ea0a3f68a62219203b461c21494999d3b4", 0),
    55: ("0x1eac402b247b82136465e379b7649f8f1a01cc082312b5ea743599568dd7cb87", 3),
}
REVERTED = "0xd491f9565cc8a403def26d5dc11bb2d25f60308ab5ffd4db81dc9189f4ea65fe"
CASES = {
    "reverted": "Transaction reverted",
    "wrong root": "trusted root",
    "wrong block": "Selection absent",
    "unknown transaction": "Selection absent",
    "other receipt": "Inclusion root mismatch",
    "missing receipt": "Incomplete stored block",
    "raw substitution": "Block entry mismatch",
    "receipt placement": "Block entry mismatch",
    "bad parent": "Sepolia header rejected",
}
EXPIRED = "time window|Checkpoint expired"
ENGINES = {
    "desktop": ("chromium", 1440, 900, False),
    "phone": ("chromium", 412, 915, True),
    "webkit": ("webkit", 390, 844, True),
    "tablet": ("webkit", 1024, 768, True),
    "firefox": ("firefox", 1366, 768, False),
}

def require(check, text):
    if not check:
        raise ValueError(text)

def fixed(path, digest):
    require(path.is_file() and not path.is_symlink() and path.stat().st_size < 1048576, "kit member")
    b = path.read_bytes()
    require(hashlib.sha256(b).hexdigest() == digest, "unexpected kit member")
    return b

def material(folder):
    return [
        fixed(folder/"public.mjs",
            "e48f984c46277843261008747bc6c1e8dca25893c5c51093291e87033d30674f"),
        fixed(Path(__file__).with_name("offline-receipt.mjs"),
            "4041a8934c17ca83b80894e33a638192a970ba579a5642c360a1ccc56ed58148"),
        fixed(folder/"historical.json",
            "90a3f8075013d2c56eaad4c4103b6173a2c1a6a780979aadfbddb57813bde10d"),
    ]

CALL = """async ({kind,root,blockHash,txHash})=>{
    const x=structuredClone(window.input);
    switch(kind) {
      case 'wrong root':root=x.parent.hash;break;
      case 'wrong block':blockHash=x.parent.hash;break;
      case 'unknown transaction':txHash=x.parent.hash;break;
      case 'other receipt':x.rows[0].logs[0].data='0xab';break;
      case 'missing receipt':x.rows.pop();break;
      case 'raw substitution':x.txs[55]=x.txs[0];break;
      case 'receipt placement':x.rows[38]=x.rows[6];break;
      case 'bad parent':x.parent.stateRoot=x.block.stateRoot;break;
    }
    try{return await window.makeReader(x)({root,blockHash,txHash});}
    catch(e){return {refusal:e.message};}
}"""

def run(p, assets, name):
    engine, width, height, mobile = ENGINES[name]
    opts = {}
    custom = os.environ.get({"webkit":"CAW_WEBKIT_BIN","firefox":"CAW_FIREFOX_BIN"}.get(engine,"CAW_CHROMIUM_BIN"))
    if custom:
        opts["executable_path"] = custom
    browser = getattr(p, engine).launch(**opts)
    attempted, refusals, passed = [], [], []
    try:
        context = browser.new_context(viewport=dict(width=width,height=height),has_touch=mobile,
            offline=True, service_workers="block", **({"is_mobile":True} if mobile else {}))
        def intercept(route):
            attempted.append("unrecognized")
            route.abort()
        context.route("**/*", intercept)
        page = context.new_page()
        # Feed the fixed bytes straight into a blank document. In offline
        # mode WebKit and Firefox can reject even a routed navigation.
        def module_url(body):
            return b"data:text/javascript;base64,"+b64encode(body)
        bundle, adapter, data = assets
        require(adapter.count(b"'./public.mjs'")==1, "reader module binding")
        bridge = adapter.replace(b"'./public.mjs'", b"'"+module_url(bundle)+b"'")
        page.evaluate("""async ([bridge,data]) => {
          const {archiveReader}=await import(bridge);
          window.input=JSON.parse(data);
          window.makeReader=archiveReader;
        }""", [module_url(bridge).decode("ascii"), data.decode("utf8")])
        def invoke(kind, tx):
            return page.evaluate(CALL, dict(kind=kind, root=ROOT, blockHash=BLOCK, txHash=tx))
        def reject(kind, reason):
            result=invoke(kind, REVERTED if kind=="reverted" else SELECTIONS[55][0])
            require(set(result)=={"refusal"} and re.search(reason,result["refusal"]),
                kind+" refused for unexpected reason: "+str(result.get("refusal","accepted"))[:140])
            refusals.append(kind)
        def accept(i):
            tx, logs = SELECTIONS[i]
            result=invoke("unchanged",tx)
            require(result==dict(scope="HISTORICAL_RECEIPT_ONLY",height=12373674,hash=BLOCK,transactions=152,
                parentStateRoot=BEFORE,stateRoot=AFTER,index=i,transaction=tx,status="0x1",logs=logs,expires=EXPIRES,
                executionReplayed=False,liveCanonicality=False,independentTrust=False,deploymentEnabled=False,
                signingEnabled=False), "browser result disagrees at "+str(i)+" "+str(result.get("refusal",""))[:140])
            passed.append(i)
        # The ordinary current date is tested first. Only this isolated
        # historical test changes its browser clock. The module never does.
        require(page.evaluate("Date.now()") > EXPIRES*1000, "needs a real time after this historical sample")
        reject("current clock", EXPIRED)
        def at(seconds):
            page.clock.set_fixed_time(datetime.fromtimestamp(seconds,tz=timezone.utc))
            require(page.evaluate("Date.now()")==seconds*1000, "fixture clock in milliseconds")
        at(OBSERVED)
        for i in SELECTIONS:
            accept(i)
        for kind,pattern in CASES.items():
            reject(kind,pattern)
        at(EXPIRES-1)
        accept(55)
        at(EXPIRES)
        reject("at expiry", EXPIRED)
        at(EXPIRES+1)
        reject("past expiry", EXPIRED)
        require(not attempted, "unrecognized request")
        return dict(engine=engine,version=browser.version,viewport=[width,height],mobileEmulation=mobile,
            atObservation=passed[:-1],oneSecondBeforeExpiry=passed[-1],refused=refusals,unexpectedRequests=len(attempted))
    finally:
        browser.close()

def main():
    if len(sys.argv)<2 or any(k not in ENGINES for k in sys.argv[2:]):
        sys.exit("python3 test-offline-receipt.py KIT [desktop phone webkit tablet firefox]")
    selection=sys.argv[2:] or list(ENGINES)
    assets=material(Path(sys.argv[1]))
    with sync_playwright() as p:
        runs={n:run(p,assets,n) for n in selection}
    print(json.dumps(dict(scope="HISTORICAL_RECEIPT_ONLY",block=12373674,hash=BLOCK,
        observedAt=OBSERVED,expires=EXPIRES,bootstrapSlot=11833568,root=ROOT,
        offlineBrowser=True,networkFallback=False,transactionsPerFullCheck=152,
        initialTrustEstablished=False,executionReplayed=False,signingEnabled=False,
        deploymentEnabled=False,publicTransactions=False,runs=runs),indent=2))

if __name__ == "__main__":
    main()
