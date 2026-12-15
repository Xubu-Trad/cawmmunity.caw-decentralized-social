"""Compare a local reading bundle with its saved hosting record. No extraction or network."""
from pathlib import Path
from hashlib import sha256
import argparse
import io
import json
import tarfile


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def identify(path, domain, candidate):
    require(path.stat().st_size <= 32_000_000, 'unexpected package size')
    plan, = (p for p in candidate['sites'] if p['domain'] == domain)
    required = {'dist/.openai/hosting.json', 'dist/server/index.js'}
    if domain == 'cawmmunity.tech':
        required.update(prefix + filename
                        for prefix in ('dist/drizzle/', 'dist/.openai/drizzle/')
                        for filename in ('0000_flock.sql', '0001_note_photos.sql'))
    members = {}
    with tarfile.open(path) as package:
        for member in package:
            if member.isdir():
                require(any(k.startswith(member.name + '/') for k in required), 'extra folder')
                continue
            name = member.name
            require(member.isreg() and name in required and name not in members, 'unexpected entry')
            limit = 24_000_000 if name == 'dist/server/index.js' else 32_768
            require(0 < member.size <= limit, 'entry size')
            members[name] = package.extractfile(member).read()
    require(set(members) == required, 'missing file')
    for name in required:
        if name.startswith('dist/drizzle/'):
            require(members[name] == members[name.replace('dist/', 'dist/.openai/')], 'schema mismatch')
    config = json.loads(members['dist/.openai/hosting.json'])
    require(config.get('d1') == plan['database'], 'database binding')
    worker = sha256(members['dist/server/index.js']).hexdigest()
    require(worker == plan['worker'], 'worker changed')
    # Reconstruct the stored representation, distinct from the compressed local upload.
    result = io.BytesIO()
    with tarfile.open(fileobj=result, mode='w', format=tarfile.PAX_FORMAT) as tar:
        for name, data in sorted(members.items()):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            info.mode = 0o644
            tar.addfile(info, io.BytesIO(data))
    return {'domain': domain, 'worker': worker, 'files': len(members),
            'upload': 'sha256:' + sha256(path.read_bytes()).hexdigest(),
            'stored': 'sha256:' + sha256(result.getvalue()).hexdigest(),
            'size': result.tell()}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', type=Path)
    p.add_argument('domain', choices=('cawmmunity.tech', 'cawmmunity.codes'))
    p.add_argument('expected', help='sha256:… from the saved version or "predict" before saving')
    args = p.parse_args()
    manifest = Path(__file__).resolve().parents[1] / 'reading' / 'candidate.json'
    result = identify(args.archive, args.domain, json.loads(manifest.read_bytes()))
    if args.expected != 'predict':
        require(result['stored'] == args.expected, 'saved representation mismatch')
    print(json.dumps({**result, 'compared': args.expected != 'predict'}))


if __name__ == '__main__':
    main()
