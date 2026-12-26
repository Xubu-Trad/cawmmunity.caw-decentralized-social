#!/usr/bin/env bash
# Read-only comparison of public proof fixtures. No trust decision from these pins.
set -euo pipefail
umask 077
if [[ "${1:-}" == short || "${1:-}" == uncertain ]]; then
  # The parser checks the shape, with no access to the period archive.
  HISTORY=unused
else
  : "${HISTORY:?Absolute path to 35 independently checked Sepolia period files required}"
  [[ "$HISTORY" == /* && -d "$HISTORY" ]] || exit 2
fi
cd "$(dirname "${BASH_SOURCE[0]}")/.."
[[ $# == 1 && ( "$1" == historical || "$1" == restart || "$1" == short || "$1" == rotation || "$1" == uncertain ) ]] || exit 2
if [[ "$1" != short && "$1" != uncertain ]]; then node history-check.mjs "$HISTORY" >&2; fi
export GOTOOLCHAIN=local GOWORK=off GOPROXY=off CGO_ENABLED=0

p1=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
p2=f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd
p3=2d21b236f3e171b4eddf4507dc90c17d5752535babf6c885e7714124816adcee
p4=fdb0a74263aa71c158542326f7993b5d4efa7c8ec3b01854a810779d7ad8d3f2
w3=1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b
w4=916e0884dcfe2d59c94b3f280fb437f683b968cca30f10c0b43e923f08e1a63f
p5=08a51e7267739d402b38f74c31cb6952f422613489696207b2482da4d03f6392
w5=2d59b6459cc99e599a772510d460a3063fbb932e8e01e38614304a702c65b8e8
chain=(source.json "$HISTORY" reference-lineage/checkpoint "$p1" reference-advance/next "$p2" reference-window/current "$p3")
end=reference-restart/fresh
last=reference-replacement/new
old=("${chain[@]}" "$w3" "$end" "$p4" "$w4" "$last" "$p5" "$w5")
p6=cae8da63f9988d22222efb901f387e9de2a129b19da3f59404b5291cb482387a
p7=d55bbb5e9f03d4678c27318aad4bbc77001e79cbcda36d007d327bd6c0f19fc7
w7=6f279260971665ee902c4995be87d988afb7aa8109280c15a54727395e365678
tail=(reference-gap/gap "$p6" reference-gap/paired "$p7" "$w7")
p8=4374b3114a27f007e3fc89636a02b89991935192f4a6c621fd437478b39f4356
w8=83011f47c4059021246c9e51882b26c265c0e2dfc7b1100b8ba1ac6a0d23d8df
steps=("${old[@]}" "${tail[@]}" reference-continued/step "$p8" "$w8")
r=origin/reference
ninth=("$r/nine" e2188b49b0442825b38527c0d0e41f650109d26ccc67611a0ae945e5c131697e 2ec0b26ebe499c3ade835a626c4890da8fda03a1a599c29855134b0ca754d286)
t=origin/renewal/ten
h=origin/peer-cycle
p10=045086c598b2fd6dd0baf8ac79e92fb606e98411b45a2065bede81d00d371956
w10=55bbb8fbcd5c8a72cf7edb2fc6a0db3b61553ab9c5828e552db6e56d0ba235bd
latest=origin/corroboration
p11=f095509e20afb746275f5aa3532a0a3a56b8f2003e5e3e570963a0be17d0d795
w11=79eac57c74e5244b915fd05cb9b8e8b92fff97bc9b5264c8c4c6c1571810dfba
p12=d3e4e6c66f8aa4a4009ff7eed3eff0292f346dd2d465d8756c5920e1e78efaf9
w12=dda7e09e0ac24e9993ab066603d2204b1a280f78af1e501201e9bd56af4a4b2d
all=("${steps[@]}" "${ninth[@]}" "$t" "$p10" "$w10" "$latest/eleven" "$p11" "$w11" "$h/twelve" "$p12" "$w12")
export P13=308957ede7013e982fcc720c02e46ebf51e36cdeae8a34ef3e1fb1fca5040741 W13=093077c71858c74d58ffa7ac75ff939ac1b54017c82d892744c75575c197a370
all13=("${all[@]}" origin/holder-check/thirteen "$P13" "$W13")
p14=dfac365c617c4b3e6ae7d397a3373bb9db71d6da30a93d4db3137af49cc9c54d
prefix=(-- verify 13 tenderly "${all13[@]}")
suffix=("origin/reopened/fourteen" "$p14")
suffix+=("origin/reopened/fifteen" 25c9961c85753a58d4c8d7c46c01d019ef48712d2e66123a66d178de68baf8a8 5dabce72f1e63277cd3edf050f35a9ad3b36d23f94f4339dc367d541d6da86c7)
suffix+=("origin/reopened/sixteen" 3b6457c25fb0e56f1d2f0a0645bb8bf48b3149404bbc37e05e4331eb8810df4e dfe9903afd41f6aea7a794d5bc2b877dbca153ea48e10b76237a5fc77be474e0)
p=eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648
h=bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053
o=origin/reopened/short
prior=(control 15 origin/origins.json "$p" origin/header-source.json "$h" "$o/origin.json" 465d2647f8d040a33601aa0916a1652c4c52df6fbbc028a12c3bf49286e79b14 "$o/header.json" f95f9aa81e479cb21b37845a6d6946150dcc30dc73b82eca8be42f50bfeeacbc "$o/follow.json" f109be63dc5ff869570bdaf3fb453a0f4a43ef909e775dbb612572de5fb12a7d against)

case "$1" in
  uncertain)
    # Require a specific timing refusal, after both implementations agree.
    node --input-type=module - historical "${prior[@]}" "${suffix[@]}" "${prefix[@]}" <<'JS'
import assert from 'node:assert/strict'
import {split,shortPath} from './origin/aligned.mjs'
await assert.rejects(shortPath(split(process.argv.slice(2)),Math.floor(Date.now()/1000)),
  {code:'ERR_ASSERTION',message:'signature time overlaps clock uncertainty'})
console.log('Short observation refused at 14 seconds with a 15-second clock bound')
JS
    ;;
  short)
    # This checks the short path only. Print no archive comparison or approval.
    node --input-type=module - historical "${prior[@]}" "${suffix[@]}" "${prefix[@]}" <<'JS'
import {split,shortPath} from './origin/aligned.mjs'
const x=await shortPath(split(process.argv.slice(2)),Math.floor(Date.now()/1000))
console.log(JSON.stringify({scope:'PUBLIC_SHORT_PATH_ONLY',...x.tip,initialTrustEstablished:false}))
JS
    ;;
  restart)
    exec node resume-gap.mjs verify "${suffix[@]:0:5}" "${prefix[@]}"
    ;;
  rotation)
    suffix+=("origin/rotation-five/seventeen" c58ff796261e06e405daad490ebab01d14bfac97e2d21126de2dd8aa5b89ba2f f0ac20507313d68f27ac390ca5cb3a4430ebbe78d07fc4f80c312808d0a3c3cc)
    suffix+=("origin/rotation-five/eighteen" fdafeea9b3e5ae53874ebc9591c01133a781f3c801d5cbdffaa8fb3561be79a9 7b8e9a4aec7ec9eeb20b57cb4c64e47b480652be6989246542771d64b67e2abb)
    # Apply the same uncertainty to the actual signed frames at stops 14–18.
    node --input-type=module - verify "${suffix[@]}" "${prefix[@]}" <<'JS'
import {recover} from './resume-gap.mjs'
const report=await recover(process.argv.slice(2),15)
console.log(JSON.stringify(report,null,2))
JS
    ;;
  historical)
    exec node origin/aligned.mjs historical "${prior[@]}" "${suffix[@]}" "${prefix[@]}"
    ;;
esac
