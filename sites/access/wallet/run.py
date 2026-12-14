"""Bilingual wallet integration on a temporary copy of the pinned local rehearsal."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ACCESS = HERE.parent
BROWSER = ACCESS.parents[1] / "release/sepolia/browser"
TRANSFER = BROWSER / "transfer"


def build(target):
    for name, digest in [
        ("run.py", "b3f8aa9bacded42a1571000367a12c6e7dc8c85d6dca09cb5621549e3d7d8566"),
        ("assets.mjs", "97ff1475762d6f305f465067bf46710ea82cfb76dfbec275d54cb4c4faf690d0"),
    ]:
        if hashlib.sha256((TRANSFER / name).read_bytes()).hexdigest() != digest:
            raise ValueError("Review transfer changes first")
    parent = runpy.run_path(str(TRANSFER / "run.py"))
    parent["prepare"](target)
    replace = parent["replace"]

    labels = {}
    for lang in ["en", "ja"]:
        file = ACCESS / "messages" / (lang + ".json")
        catalog = json.loads(file.read_text(encoding="utf-8"))["messages"]
        select = {k: v for k, v in catalog.items() if k.startswith(("wallet.", "review."))}
        select["nav.title"] = select["wallet.page"]
        labels[lang] = select
    (target / "wallet-labels.mjs").write_text("export default " + json.dumps(labels) + ";\n")
    for asset in [HERE / "labels.mjs", HERE / "ui.mjs", ACCESS / "locale.mjs"]:
        (target / asset.name).write_bytes(asset.read_bytes())
    css = target / "wallet.css"
    css.write_bytes(css.read_bytes() + b"\n" + (HERE / "wallet.css").read_bytes())

    trial = target / "rehearsal.mjs"
    js = "import {display,guard,review,resultLine,resultTitle,routes} from './ui.mjs';\n" + trial.read_text()
    for old, new in [
        ("const set=(id,s)=>{el(id).textContent=s;};", "const set=display;"),
        ("el('review').disabled=el('op').disabled;", "el('review').disabled=el('op').disabled; guard();"),
        ("el('route').onchange=", "routes(); el('route').onchange="),
        ("title.textContent='@'+r.name+' · '+r.operation+' · '+r.role;",
         "resultTitle(title,r.name,r.operation,r.role);"),
        ("line.textContent=label+' · '+display(r.before[field])+' → '+display(r.after[field]);",
         "resultLine(line,field,display(r.before[field]),display(r.after[field]));"),
        ("set('summary',summary.join('\\n'));", "review(summary,el('op').value,digest);"),
    ]:
        js = replace(js, old, new)
    trial.write_text(js)

    # The second entry remains read-only. No signer, trial fixture or local
    # dispatcher is imported into the Sepolia wallet path.
    preview = target / "public.mjs"
    js = "import {display} from './ui.mjs';\n" + preview.read_text()
    js = replace(js, "el('address').textContent=el('proof').textContent='';",
                 "display('address','');display('proof','');")
    js, count = re.subn(r"(?:el\('(balance|accountState|address|proof)'\)|proof)\.textContent=([^;]+);",
                        lambda match: "display('" + (match[1] or "proof") + "'," + match[2] + ");", js)
    if count != 13 or ".textContent=" in js:
        raise ValueError("Unexpected read-only interface " + str(count))
    preview.write_text(js)


def instrument(target, engine):
    replace = runpy.run_path(str(TRANSFER / "run.py"))["replace"]
    # This observation exists only in the generated loopback test entry.
    # Retain no key, signature, request or transaction data in test output.
    path = target / "dispatch.mjs"
    js = replace(path.read_text(), "const clear=()=>", """
  if(location.hostname!=='127.0.0.1') throw Error('Only disposable local rehearsals');
  window.operationFingerprint=()=>keccak256(new TextEncoder().encode(
    JSON.stringify(pending,(_k,v)=>typeof v==='bigint'?String(v):v)));
  const clear=()=>""")
    path.write_text(js)
    suite = target / "test-browser.py"
    helpers = (HERE / "checks.py").read_text()
    src = suite.read_text()
    if engine == 'webkit':
        src = replace(src, 'browser=pw.chromium.launch()',
                      'browser=pw.webkit.launch(executable_path=os.getenv("CAW_WEBKIT_BIN"))')
    for old,new in [
        ('def rehearsal(browser, width, artifacts):', helpers+'\ndef rehearsal(browser, width, artifacts):'),
        ('    return page\n', '    initial(page)\n    return page\n'),
        ("            if op not in ('claim','fund'):\n                page.select_option",
         """            compare_review(page,op,'initial')
            if op not in ('claim','fund'):
                page.select_option"""),
        ("                press(page,'sign')\n                status('Signed on this device')\n                if failover:",
         """                pick(page,'ja')
                press(page,'sign')
                expect(page.locator('#notice')).to_contain_text('まだ送信していません',timeout=30000)
                pick(page,'en')
                status('Signed on this device')
                compare_review(page,op,'signed')
                if failover:"""),
        ("                    assert 'Sepolia ETH' in page.inner_text('#gas')",
         """                    assert 'Sepolia ETH' in page.inner_text('#gas')
                    compare_review(page,op,'gas')"""),
        ("            press(page,'submit')\n            if drop:",
         """            pick(page,'ja')
            press(page,'submit')
            expect(page.locator('#notice')).to_contain_text('応答がありません' if drop else '公開ネットワークでの確定は確認していません',timeout=60000)
            pick(page,'en')
            if drop:"""),
        ("            tx=page.inner_text('#hash')",
         """            tx=page.inner_text('#hash')
            pick(page,'ja')
            assert page.inner_text('#hash')==tx
            assert 'ローカルで検証済み' in page.inner_text('#outcome')
            if op=='move':
                assert fixture['buyer'] in page.inner_text('#reports')
                assert '所有権の世代番号' in page.inner_text('#reports')
                assert '39000 → 39000' in page.inner_text('#reports')
                page.locator('#result').evaluate("e=>e.scrollIntoView({block:'start'})")
                capture(page,'ja-after')
            pick(page,'en')
            assert not page.evaluate("window.policy")"""),
        ("body='A light above the rooftops.'", "body='屋根の上の灯り <em>月</em> @nightjar #CAW 1.25 tCAW'"),
        ("                return page.inner_text('#digest')",
         """                compare_review(page,'move','pending' if pending else 'first')
                return page.inner_text('#digest')"""),
        ("            assert page.evaluate('window.submissions')==count",
         """            pick(page,'ja')
            assert '金額が変わりました' in page.inner_text('#notice')
            pick(page,'en')
            assert page.evaluate('window.submissions')==count"""),
        ("            status('no longer owns')",
         """            status('no longer owns')
            pick(page,'ja')
            assert '所有していません' in page.inner_text('#notice')
            assert not page.evaluate('window.policy')
            pick(page,'en')"""),
        ("        press(page,'switch')", """        public_change(page,'もう一度接続してください')
        press(page,'switch')"""),
        ("        shot(page,'preview')", """        public_change(page,'依存します')
        shot(page,'preview')"""),
        ("        page.evaluate('window.changed()')",
         """        public_change(page,'検証できませんでした')
        assert not page.evaluate('window.policy')
        page.evaluate('window.changed()')"""),
    ]:
        src = replace(src, old, new)
    suite.write_text(src)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--width", choices=[390,1440], type=int)
    parser.add_argument("--observation", type=Path)
    parser.add_argument("--artifacts", type=Path)
    args = parser.parse_args()
    if not (args.artifacts or args.observation):
        parser.error("Supply disposable contracts and/or the observer sample")
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=False)
        os.environ["CAW_LANGUAGE_SHOTS"]=str(args.shots.resolve())
    os.environ.pop("CAW_ADAPTER_SHOTS", None)
    subprocess.run(["node", str(ACCESS / "check.mjs")],check=True)
    with TemporaryDirectory(prefix="readers-",dir=BROWSER) as folder:
        target = Path(folder)
        build(target)
        instrument(target,args.engine)
        for sample,flag in [(args.observation,["--observation"]),(args.artifacts,[])]:
            if sample:
                width=["--width",str(args.width)] if args.width else []
                subprocess.run([sys.executable,"-B",str(target/"test-browser.py"),
                                *flag,str(sample.resolve()),*width],check=True)
