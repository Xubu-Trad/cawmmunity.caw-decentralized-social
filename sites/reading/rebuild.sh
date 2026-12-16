#!/usr/bin/env bash
# Run from the repository root. No host access, production users, secrets or chain.
set -euo pipefail
[[ $# == 1 && ! -e "$1" ]] || { echo 'Expected one new output directory' >&2; exit 2; }
mkdir -- "$1"
out=$(cd -- "$1" && pwd -P)
export PYTHONDONTWRITEBYTECODE=1
g=sites/reading
node --test "$g/catalog.test.mjs" "$g/availability.test.mjs"
node "$g/review.mjs" "$out/languages"
node sites/build.mjs --check
node sites/access/build.mjs "$out/source"
python3 -B release/sepolia/browser/pilot/prepare.py --export "$out/reference"
node sites/edition/build.mjs "$out/source/preview" "$out/reference" "$out/edition"
python3 -B "$g/ledger.py" --export "$out/ledger"
node "$g/build.mjs" "$out/edition" "$out/ledger" "$out/preview"
python3 -B "$g/bundle.py" "$out/preview" "$out/ledger" "$out/dist"
node "$g/verify.mjs" "$out/preview" "$out/dist" "$out/verification"
diff -qr "$out/ledger" "$out/verification/recovered"
printf 'Report: %s\nReading copies: %s\nLanguage review: %s\n' \
  "$out/verification/report.json" "$out/preview" "$out/languages/review.html"
