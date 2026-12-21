# Rebuilding the paired alpha

These are the exact static files, code and two schema definitions needed to start from Reading 16.3. [The index](files.json) maps both destinations to existing files and records their SHA-256 digests. The 311 destinations use 163 distinct source paths with 163 distinct SHA-256 values. Of those, 127 were already present elsewhere in the repository. The other 36 text files are here with a final `.txt` suffix so they can be inspected as prior sources. Both sites use the same copy where the bytes agree.

From a clean checkout with original LF line endings and Node 24.20.0 on Linux, run the following from the repository root in an offline environment.

```bash
set -eu
umask 077
w=$(mktemp -d)
r=sites/common-room
node "$r/rebuild.mjs" "$w/run"
export CAW_PAIR="$w/run/pair"
node "$r/asset-check.mjs" "$CAW_PAIR"
node --test "$r/practice.test.mjs" "$r/topics.test.mjs"
```

The script reads only repository sources. It checks the index and each file, prepares the prior pair in a fresh directory and supplies two local placeholders for packaging. The real hosting account, custom-domain settings, credentials and live database are never needed or included. The initial database definition has no Journal entries. The worker build verifies the previous two outputs before applying changes, then checks both final SHA-256 digests. The placeholders do not describe a hosting project. Never upload this local test directory to a service.

Only the transition is frozen here. Make new changes in [the reviewed source directory](../), not by editing a frozen input. In particular, the old text and images in this folder are inputs to the release builder, not individual files to serve.
