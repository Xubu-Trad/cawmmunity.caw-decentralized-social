"""Export only the translated read-only client or start a disposable local rehearsal."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse, runpy, subprocess

HERE = Path(__file__).resolve().parent
BROWSER = HERE.parents[1] / 'release/sepolia/browser'
pilot = runpy.run_path(str(BROWSER/'pilot/prepare.py'))

def build(folder, offline=False):
    pilot['build'](folder)
    subprocess.run(['node', str(HERE/'ledger.mjs'), str(folder),*(['--offline'] if offline else [])],check=True)

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--export', type=Path)
    group.add_argument('--local', type=Path)
    args=parser.parse_args()
    with TemporaryDirectory(prefix='reading-',dir=BROWSER) as temp:
        target=Path(temp)
        build(target,bool(args.export))
        if args.export:
            pilot['run'](target,'serve.mjs','--export',str(args.export.resolve()))
        else:
            pilot['run'](target,'rehearsal-server.mjs',str(args.local.resolve()))
