"""Launch one self-contained identity test at a time. Local only."""
from pathlib import Path
import subprocess,sys,os,re,json
root=Path(__file__).resolve().parent
release,out=map(Path,sys.argv[1:3])
out.mkdir(exist_ok=False,parents=True)
summary=[]
for browser in sys.argv[3:] or ['chromium','webkit','firefox']:
    assert browser in ['chromium','webkit','firefox']
    with subprocess.Popen(['node',str(root/'preview.mjs'),str(release),'0','tech'],stdout=subprocess.PIPE,text=True) as proc:
        try:
            url=proc.stdout.readline().strip()
            assert re.fullmatch(r'http://127\.0\.0\.1:\d+',url)
            env={**os.environ,'TEST_URL':url}
            subprocess.run([sys.executable,str(root/'account-browser.py'),str(out/browser),browser],env=env,check=True)
            report=json.loads((out/browser/'isolation.json').read_text())['tests'][0]
            assert report['ok'] and len(report['checks'])==34
            summary.append(report)
            (out/'results.json').write_text(json.dumps({'scope':'Fictional logins over loopback, no provider or actual devices.','runs':summary},indent=2)+'\n')
        finally:
            proc.terminate()
            proc.wait(timeout=12)
print('passed',sum(len(x['checks']) for x in summary))
