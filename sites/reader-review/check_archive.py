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


# Pin the reviewed projects by the digests of their saved configuration files.
# No host token or project identifier belongs in these public tests.
PAIR = 'fa43524d6063bf887d21250e80506c2e882172198945e228c3b57013690c546a'
PROJECT = {
    'cawmmunity.tech': 'f9cf63af2661a0d931cf6070a85ecc47d8fd031087b12f1b04e6406249aeefe2',
    'cawmmunity.codes': 'dd1900a292a053ece454f2d14bc2e17e7448c6422f21f51b06e44db40a271309',
}
SQL = {
    '0000_flock.sql': 'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
    '0001_note_photos.sql': 'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5',
}


def paired():
    file = Path(__file__).resolve().parents[1] / 'reading' / 'candidate.json'
    raw = file.read_bytes()
    require(sha256(raw).hexdigest() == PAIR, 'unexpected paired release')
    return json.loads(raw)


def filenames(domain):
    required = {'dist/.openai/hosting.json', 'dist/server/index.js'}
    if domain == 'cawmmunity.tech':
        required.update(folder + name for folder in ('dist/drizzle/', 'dist/.openai/drizzle/') for name in SQL)
    return required


def check_layout(domain, members):
    require(set(members) == filenames(domain), 'unexpected package contents')
    config = members['dist/.openai/hosting.json']
    require(sha256(config).hexdigest() == PROJECT[domain], 'project or configuration changed')
    if domain == 'cawmmunity.tech':
        for name, pin in SQL.items():
            for folder in ('dist/drizzle/', 'dist/.openai/drizzle/'):
                require(sha256(members[folder + name]).hexdigest() == pin, 'migration changed')


def contents(path, domain):
    require(path.stat().st_size <= 32_000_000, 'unexpected package size')
    required = filenames(domain)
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
    check_layout(domain, members)
    return members


def compare(domain, candidate, members):
    check_layout(domain, members)
    plan, = (p for p in candidate['sites'] if p['domain'] == domain)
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
            'stored': 'sha256:' + sha256(result.getvalue()).hexdigest(),
            'size': result.tell()}


def identify(path, domain, candidate):
    result = compare(domain, candidate, contents(path, domain))
    return {**result, 'upload': 'sha256:' + sha256(path.read_bytes()).hexdigest()}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', type=Path)
    p.add_argument('domain', choices=('cawmmunity.tech', 'cawmmunity.codes'))
    p.add_argument('expected', help='sha256:… from the saved version or "predict" before saving')
    args = p.parse_args()
    result = identify(args.archive, args.domain, paired())
    if args.expected != 'predict':
        require(result['stored'] == args.expected, 'saved representation mismatch')
    print(json.dumps({**result, 'compared': args.expected != 'predict'}))


if __name__ == '__main__':
    main()
