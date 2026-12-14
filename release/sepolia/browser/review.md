# Reproduce the Sepolia browser verifier

The [review inventory](review.json) binds a browser build to its funded-account adapter and the existing blocked preparation record. It covers the worker, application scripts, compiler pins, lockfiles, fixtures, browser tests, source adapters and packaged guide. The original funded rehearsal and any reports about it retain their original scope. Independent review of this inventory is pending.

## For a reviewer

Use a clean checkout of the exact Git commit under review. Record its full SHA and obtain the expected inventory SHA-256 separately from the author or another reviewer. Use Linux, Node 24.20.0, npm and Python with Playwright Chromium. From the repository root run

```sh
git rev-parse HEAD
sha256sum release/sepolia/browser/review.json
npm ci --prefix release/sepolia/browser --ignore-scripts
node sites/build.mjs
node release/sepolia/browser/review.mjs
python3 sites/test-observer.py
python3 release/sepolia/browser/test-throttle.py
python3 release/sepolia/browser/test-rejections.py
```

Compare both identifiers before relying on the result. A nonzero exit means the check did not complete successfully. The verifier invokes the frozen preparation checks, rebuilds the packaged websites in memory and checks the full site checksum list. It compares the locally derived inventory byte for byte with the committed file. The test page uses recorded responses. See the [separate live and local checks](README.md) for the public network and the funded-name transfer exercise.

Report the commit, inventory digest, Node and browser versions, commands, failures, and any checks omitted. Include the starting root source, finalized slot and block hash if you ran a live check. Never supply a key or sign anything for this review.

## Scope

This check identifies the files a reviewer tested. It cannot establish trust in the initial root, confirm the bytes a host serves, approve a deployment, or authorize payments. A person who changes both a file and its expected hash can generate a new inventory. Retain the independently obtained commit and digest when comparing reports.

Maintainers preparing a new revision can regenerate the website checksums with `node sites/build.mjs --record` and then the inventory with `node release/sepolia/browser/review.mjs --record`. Review both diffs. Do not regenerate expected files during independent reproduction.
