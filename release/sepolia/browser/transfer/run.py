"""Build the quantified transfer rehearsal beside the frozen adapter for one run."""
from pathlib import Path
from tempfile import TemporaryDirectory
from hashlib import sha256
import json
import subprocess
import sys

here = Path(__file__).resolve().parent
adapter = here.parent / 'adapter'


def replace(text, before, after):
    if text.count(before) != 1:
        raise ValueError('Reviewed adapter boundary changed')
    return text.replace(before, after)


def prepare(target):
    source = (adapter / 'manifest.json').read_bytes()
    if sha256(source).hexdigest() != '6c3c37b909a696c3e6f193c6703e15271479a78a44490923686b3b0206ed84c5':
        raise ValueError('Different wallet manifest')
    for name, expected in json.loads(source)['sources'].items():
        if not name.startswith('release/sepolia/browser/adapter/'):
            continue
        item = adapter / Path(name).name
        data = item.read_bytes()
        if sha256(data).hexdigest() != expected:
            raise ValueError('Wallet source changed')
        (target / item.name).write_bytes(data)
    serve = target / 'serve.mjs'
    serve.write_text(replace(serve.read_text(), "bundle('adapter/'+", "bundle('"+target.name+"/'+"))
    script = target / 'dispatch.mjs'
    code = "import {assets,confirmAssets} from '../transfer/assets.mjs';\n" + script.read_text()
    code = replace(code, 'return {draft,request,payee,recipient,digest,summary};', """
    const snapshot=request.op==='move'?await assets(record,rpc,request):undefined;
    if(snapshot)summary.splice(1,0,...snapshot.lines);
    return {draft,request,payee,recipient,digest,summary,snapshot};""")
    for boundary in ['const {publicKey,signature}=await sign(p.digest,record.keyHash);',
                     'p.sent=relay;', 'p.sent={from:ticket.account};']:
        code = replace(code, boundary, """if(p.request?.op==='move'){
      await confirmAssets(p.snapshot,record,rpc,p.request);
      await check();
    }
    """ + boundary)
    script.write_text(code)
    test = target / 'test-browser.py'
    suite = replace(test.read_text(), "                if op=='publish':", """
                if op=='move':
                    summary=page.inner_text('#summary')
                    assert 'Moving with the name · 39000 tCAW' in summary
                    assert 'Available · 39000 tCAW' in summary and 'Staked · 0 tCAW' in summary
                    assert '5000 tCAW staking' in summary
                    assert fixture['buyer'] in summary and 'Personal wallet assets stay' in summary
                    shot(page,'review-final')
                if op=='publish':""")
    suite = replace(suite, "            peer=page.evaluate(", """
            def review_move(total,available,pending):
                page.select_option('#op','move')
                page.fill('#recipient',fixture['buyer'])
                press(page,'review')
                expect(page.locator('#reviewPanel')).to_be_visible(timeout=30000)
                summary=page.inner_text('#summary')
                assert f'Moving with the name · {total} tCAW' in summary, summary
                assert f'Available · {available} tCAW (includes {pending} tCAW unsettled)' in summary
                assert 'Staked · 100 tCAW' in summary and fixture['buyer'] in summary
                return page.inner_text('#digest')
            old=review_move(45000,44900,0)
            page.select_option('#route','1')
            if width==390:
                press(page,'sign')
                status('Signed on this device')
            count=page.evaluate('window.submissions')
            peer=page.evaluate(""")
    suite = replace(suite,"            run('like',route='1',target=peer['post'])", """
            press(page,'submit' if width==390 else 'sign')
            expect(page.locator('#notice')).to_contain_text('Amounts changed',timeout=30000)
            assert page.evaluate('window.submissions')==count
            assert page.inner_text('#digest')==old
            if width==1440:
                assert page.is_visible('#sign') and page.is_hidden('#submit')
            press(page,'cancel')
            review_move(50000,49900,5000)
            shot(page,'review-pending')
            press(page,'cancel')
            print('PASS',width,'stale transfer blocked, 49900 available including 5000 pending, 100 staked',flush=True)
            run('like',route='1',target=peer['post'])""")
    test.write_text(suite)


if __name__ == '__main__':
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
        sys.exit('Usage: python3 run.py FOUR_ARTIFACTS')
    with TemporaryDirectory(prefix='transfer-trial-',dir=here.parent) as work:
        destination = Path(work)
        prepare(destination)
        subprocess.run([sys.executable, str(destination/'test-browser.py'),
                        str(Path(sys.argv[1]).resolve())], check=True)
