"""Rerun the two existing isolation suites on the new exact Workers.
Select a visitor language and use a populated Board for the guest check.
New-visitor tests (including explicit entry) use no injected preference.
"""
from runroom import *
launcher,pair,out=Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve(),outdir(sys.argv[3])
import tempfile
with tempfile.TemporaryDirectory() as temp:
    folder=Path(temp)
    for n in ['isolation','other-browser']:
        script=launcher.parent/(n+'.py')
        if n=='isolation' and not script.exists():
            script=launcher.parent.parent/'outer-frame'/'isolation.py'
        body=script.read_text()
        name='context' if n=='isolation' else 'ctx'
        entry='        '+name+'.route('
        assert body.count(entry)==1
        body=body.replace(entry,'        '+name+""".add_init_script("localStorage.setItem('caw.language.v1','en')")\n"""+entry)
        if n=='isolation':
            # The first Board used to be an alias for the combined Journal.
            # It now has no fixture. Keep the original nonempty guest check on
            # the independent Workshop fixture, and assert isolation as well.
            line="    check('Public boards remain available',pc.locator('.note').count()>0)"
            assert body.count(line)==1
            body=body.replace(line,"""    check('New first Board does not show the whole Journal',pc.locator('.note').count()==0)
    pc.goto(origin+'/#boards/workshop')
    guest(pc)
    pc.locator('article.note').first.wait_for(state='attached')
"""+line)
        if n=='other-browser':
            body=body.replace("bundle/'release.json'","bundle/'build.json'").replace("meta['stamp']","meta['after']").replace("str(base/'preview.mjs')",repr(str(launcher)))
        f=folder/(n+'.py')
        f.write_text(body)
        with start(launcher,pair,'tech') as base:
            options=[str(pair),str(out/n)] if n=='other-browser' else [str(out/n)]
            subprocess.run([sys.executable,'-B','-u',str(f),*options],check=True,
                 env={**os.environ,'TEST_URL':base[:-1]},timeout=650)
