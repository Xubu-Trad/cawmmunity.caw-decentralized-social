"""Rerun the two existing isolation suites on the new exact Workers.
Select only a visitor language before exercising the old identity cases.
New-visitor tests (including explicit entry) use no injected preference.
"""
from runroom import *
launcher,pair,out=Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve(),outdir(sys.argv[3])
import tempfile
with tempfile.TemporaryDirectory() as temp:
    folder=Path(temp)
    for n in ['isolation','other-browser']:
        body=(launcher.parent/(n+'.py')).read_text()
        name='context' if n=='isolation' else 'ctx'
        entry='        '+name+'.route('
        assert body.count(entry)==1
        body=body.replace(entry,'        '+name+""".add_init_script("localStorage.setItem('caw.language.v1','en')")\n"""+entry)
        if n=='other-browser':
            body=body.replace("bundle/'release.json'","bundle/'build.json'").replace("meta['stamp']","meta['after']").replace("str(base/'preview.mjs')",repr(str(launcher)))
        f=folder/(n+'.py')
        f.write_text(body)
        with start(launcher,pair,'tech') as base:
            options=[str(pair),str(out/n)] if n=='other-browser' else [str(out/n)]
            subprocess.run([sys.executable,'-B','-u',str(f),*options],check=True,
                 env={**os.environ,'TEST_URL':base[:-1]},timeout=650)
