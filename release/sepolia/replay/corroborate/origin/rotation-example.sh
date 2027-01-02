#!/usr/bin/env bash
# Public historical inputs. Never supply these pins as your own observations.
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
suffix+=("origin/rotation-five/seventeen" c58ff796261e06e405daad490ebab01d14bfac97e2d21126de2dd8aa5b89ba2f f0ac20507313d68f27ac390ca5cb3a4430ebbe78d07fc4f80c312808d0a3c3cc)
suffix+=("origin/rotation-five/eighteen" fdafeea9b3e5ae53874ebc9591c01133a781f3c801d5cbdffaa8fb3561be79a9 7b8e9a4aec7ec9eeb20b57cb4c64e47b480652be6989246542771d64b67e2abb)
suffix+=(until 11880544 0xfe42cd84e74b49c4b98b94f3177506cf3b2dbd075c67aa2d264125ed778b1317)
p=eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648
h=bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053
o="origin/rotation-five/earlier"
prior=(origin/origins.json "$p" origin/header-source.json "$h" "$o/origin.json" c4502af45e1b574284baefe212bdc5f121d305cfb4489e2357082c12d72ec2ab "$o/header.json" d8a55d969eb3c361b684fe8e6bb014611e221fc2fb44262060f982cc6064304c "$o/follow.json" cd8f383c977bc630e0797d3ec72cc1e8333bf51da0a3602c212c311151412cab)
o="origin/rotation-five/later"
later=(origin/origins.json "$p" origin/header-source.json "$h" "$o/origin.json" 8f4ab9bf2313ca98971176475f55db2fa8cb40e57a4db50990237b077b9752f3 "$o/header.json" c2a6872d4a405e0b358fc61a9acdaf51b68dac586d864eedd23f393a7d8fe8b6 "$o/follow.json" bdc0b148486aeab0d00945192c06546f41a75da1358fe0b802a1abc6f555da06)

case "${1:-}" in
  trace)
    exec node origin/peer-continuity.mjs historical trace 15 "${old[@]}" "${suffix[@]}" ;;
  prior)
    exec node origin/prior-stop.mjs historical control 15 "${prior[@]}" against trace 15 "${old[@]}" "${suffix[@]}" ;;
  repeat)
    # A missing executable, bad pin or earlier error does not count as the
    # expected refusal. The five-second sample fails before archive access.
    node --input-type=module - historical control 15 "${later[@]}" "${old[@]}" "${suffix[@]}" <<'JS'
import assert from 'node:assert/strict'
import {run} from './origin/peer-continuity.mjs'
await assert.rejects(run(process.argv.slice(2)),
  {code:'ERR_ASSERTION',message:'signature time overlaps clock uncertainty'})
console.log('Later observation refused at 5 seconds with a 15-second clock bound')
JS
    ;;
  *) exit 2 ;;
esac
