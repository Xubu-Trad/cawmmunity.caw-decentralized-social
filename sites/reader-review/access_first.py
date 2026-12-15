"""Run the unchanged accessibility checks on exactly the first-release inventory."""
from pathlib import Path
import sys
import check_access
from check_first import load_manifest, require

def main():
    if not __debug__:
        raise RuntimeError('Run without -O')
    if len(sys.argv)<4:
        raise SystemExit('Usage: access_first.py FIRST/preview AXE_LIBRARY NEW_REPORT')
    preview=Path(sys.argv[1])
    manifest=load_manifest(preview.parent/'separate.json')
    require(manifest['sourceInventory']==check_access.inventory, 'unexpected paired inventory')
    require(manifest['inventory']=='a46149dc8c2a71d73039904e0f3b584cd4c5e505bcdf54db004bfdbecc901249',
            'unexpected first inventory')
    # The runner hashes SHA256SUMS and all assets before loading a page.
    check_access.inventory=manifest['inventory']
    check_access.main()

if __name__=='__main__':
    main()
