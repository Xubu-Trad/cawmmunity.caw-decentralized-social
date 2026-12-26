#!/usr/bin/env bash
# These supplied values are examples, never a fresh source of trust.
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."
unset HISTORY
export GOTOOLCHAIN=local GOWORK=off GOPROXY=off CGO_ENABLED=0
old=(earlier origin/corroboration/other-holder.json 0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81
     1797824934 origin/holder-check/short-path.json a6b5b98830606aa4eb86fc995d55e61da8c2f8b87ccf4b0edacc104a804dd1ae
     origin/holder-check/earlier-store.json 520a5bddcac41b9e5ad4b3bb4da2cff91e4a7abf287302c4992b458115b31621 later)
p14=dfac365c617c4b3e6ae7d397a3373bb9db71d6da30a93d4db3137af49cc9c54d
suffix=("origin/reopened/fourteen" "$p14" gap)
suffix+=("origin/reopened/fifteen" 25c9961c85753a58d4c8d7c46c01d019ef48712d2e66123a66d178de68baf8a8 5dabce72f1e63277cd3edf050f35a9ad3b36d23f94f4339dc367d541d6da86c7)
suffix+=("origin/reopened/sixteen" 3b6457c25fb0e56f1d2f0a0645bb8bf48b3149404bbc37e05e4331eb8810df4e dfe9903afd41f6aea7a794d5bc2b877dbca153ea48e10b76237a5fc77be474e0)
suffix+=(until 11875744 0x5e247c378af4590888e40211f13f3c00fcad14e2feca872dc53c45616161e579)
p=eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648
h=bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053
o=origin/reopened/short
prior=(origin/origins.json "$p" origin/header-source.json "$h" "$o/origin.json" 465d2647f8d040a33601aa0916a1652c4c52df6fbbc028a12c3bf49286e79b14 "$o/header.json" f95f9aa81e479cb21b37845a6d6946150dcc30dc73b82eca8be42f50bfeeacbc "$o/follow.json" f109be63dc5ff869570bdaf3fb453a0f4a43ef909e775dbb612572de5fb12a7d)


case "${1:-}" in
  trace) exec node origin/peer-continuity.mjs historical trace 15 "${old[@]}" "${suffix[@]}" ;;
  compare) exec node origin/peer-continuity.mjs historical control 15 "${prior[@]}" "${old[@]}" "${suffix[@]}" ;;
  *) exit 2 ;;
esac
