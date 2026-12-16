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
    require(manifest['inventory']=='e682904ed429bd9330fd2d0f5a4596788e6075fb4f022027809d9c813af29355',
            'unexpected first inventory')
    # The runner hashes SHA256SUMS and all assets before loading a page.
    check_access.inventory=manifest['inventory']
    check_access.main()

if __name__=='__main__':
    main()
