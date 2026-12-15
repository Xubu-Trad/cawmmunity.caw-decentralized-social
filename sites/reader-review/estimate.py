"""Estimate held identities offline. Never writes an upload or makes a hosting request."""
from pathlib import Path
from hashlib import sha256
import argparse
import json
from check_first import load_manifest
from check_archive import SQL, compare, contents, paired, require


def review(root, prior, domain):
    # Only reuse the previous project's configuration and migrations. The worker
    # always comes from the new offline build and has a separate external pin.
    original = contents(prior, domain)
    older = {'sites':[{'domain':domain, 'database':'DB' if domain == 'cawmmunity.tech' else None,
                       'worker':sha256(original['dist/server/index.js']).hexdigest()}]}
    prior_stored = compare(domain, older, original)['stored']
    results = []
    for variant, directory, candidate in [
        ('first', root / 'first', load_manifest(root / 'first' / 'separate.json')),
        ('paired', root / 'paired' / 'verification', paired())
    ]:
        output = directory / domain / 'dist'
        members = {**original, 'dist/server/index.js': (output / 'server/index.js').read_bytes()}
        if domain == 'cawmmunity.tech':
            for name in SQL:
                require((output / 'drizzle' / name).read_bytes() == members['dist/drizzle/' + name],
                        'build migrations differ from the retained copy')
        observation = compare(domain, candidate, members)
        refused = []

        def reject(label, changed, expected):
            try:
                compare(domain, candidate, {**members, **changed})
            except ValueError as error:
                require(str(error) == expected, 'unexpected reason')
                refused.append(label)
                return
            raise ValueError('accepted ' + label)

        reject('older worker', {'dist/server/index.js':original['dist/server/index.js']}, 'worker changed')
        config = json.loads(original['dist/.openai/hosting.json'])
        config['project_id'] = 'other'
        reject('wrong project', {'dist/.openai/hosting.json':json.dumps(config).encode()},
               'project or configuration changed')
        if domain == 'cawmmunity.tech':
            for name in SQL:
                copies = {prefix + name: members[prefix + name] + b' ' for prefix in
                          ['dist/drizzle/', 'dist/.openai/drizzle/']}
                reject('both copies of ' + name, copies, 'migration changed')
        results.append({'variant':variant, **observation, 'refused':refused})
    return {'domain':domain,'priorStoredEstimate':prior_stored,'estimates':results}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('work', type=Path)
    p.add_argument('prior_guide', type=Path)
    p.add_argument('prior_community', type=Path)
    args = p.parse_args()
    sites = [review(args.work, args.prior_guide, 'cawmmunity.codes'),
             review(args.work, args.prior_community, 'cawmmunity.tech')]
    print(json.dumps({'manifest': 'international-reading-4',
                      'status':'LOCAL_PREDICTION_ONLY','savedComparison':'NOT_RUN',
                      'published':False,'sites':sites},indent=2))


if __name__ == '__main__':
    main()
