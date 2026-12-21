#!/usr/bin/env bash
# From any directory. HISTORY must point at the independently held locked period files.
set -euo pipefail
: "${HISTORY:?set HISTORY to an absolute directory with the 35 checked files}"
[[ "$HISTORY" == /* && -d "$HISTORY" ]] || exit 2
cd "$(dirname "$0")/.."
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
observations=(origin/origins.json eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648
  "$r/origin1.json" 6fd1506421d2cb33f2b20a34e624048dd5704d0923cc345bfaee989f81a52cec
  origin/header-source.json bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053
  "$r/header1.json" ec30056b47a48ac548e579fedf72ba4ee0426255b3ebeb9a55bfae3e3f2d688a
  "$r/proof2.json" 120b56b9d1cc2a13326f09054cefc3bb6143a887990dbe6a31f321bf2c1f254f)
target=origin/renewal
t="$target/ten"
p10=045086c598b2fd6dd0baf8ac79e92fb606e98411b45a2065bede81d00d371956
w10=55bbb8fbcd5c8a72cf7edb2fc6a0db3b61553ab9c5828e552db6e56d0ba235bd
fresh=(origin/origins.json eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648
  "$target/origin.json" be3e989de88dded8d61811916c5c214ab8a85073571f01061d1287921856558d
  origin/header-source.json bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053
  "$target/header.json" 38098ba0ea7ceaaa2326ad89fb206c23871955bc10e184312ec0739d791cdd5f
  "$target/later.json" fb04425b9d25250a3534175d3968c7cd470660e8cf95a22056415fc8aaa90cd8)
previous=27f09dd997fa324855296c5d36897d5344211c24abfa12228ed4090266dd5721
if [[ "$#" == 1 && ( "$1" == corroboration || "$1" == peer-cycle || "$1" == staggered-fixture ) ]]; then
  latest=origin/corroboration
  prior=4a558b6338594be026c3e6a57457d6c697f50f9980a7bbca473a7167bc6f6df3
  anchor=84d08ffe3b6b8b50030b4c62e934d28c57eb01566b93c31504cad3293a3787aa
  block=b35009dc8ff3d68bbffd7b5163ffa3173be8b2628517a3407d8ad3a65aa0fe03
  earlier=cb6ea24c396044f74a9ca9ef6ff6af41d699725207417651df1bdf85d09eb7ab
  parents=abeefd9272995f256a84a845ef5f4c69f9908f6d2c4c978b80f794c1b96f622b
  link=01bd17e4ee4799432ee97d1f15a76c41fc1a759a30fba179141ba63d8d7e62c9
  extended=ae64dc72291ec3f21f266acbbe8bb361d5aeeddd707b64ca48cbb70e1aa57ea4
  final=1075a38d99ce66aa1df911c169307f1f570ef802bca88d84578dac8ce03ebdc3
  p11=f095509e20afb746275f5aa3532a0a3a56b8f2003e5e3e570963a0be17d0d795
  w11=79eac57c74e5244b915fd05cb9b8e8b92fff97bc9b5264c8c4c6c1571810dfba
  if [[ "$1" == peer-cycle ]]; then
    exec node origin/peer-example.mjs --long "${steps[@]}" "${ninth[@]}" "$t" "$p10" "$w10" "$latest/eleven" "$p11" "$w11"
  fi
  entry=origin/joined.mjs
  if [[ "$1" == staggered-fixture ]]; then entry=origin/interval-example.mjs; fi
  exec node "$entry" sample historical 15 "${fresh[@]:0:2}" "${fresh[@]:4:2}" \
    "$target" "$prior" "$latest" "$anchor" "$block" "$earlier" "$parents" - "$link" -- \
    "$extended" "$final" 11 tenderly "${steps[@]}" "${ninth[@]}" "$t" "$p10" "$w10" "$latest/eleven" "$p11" "$w11"
fi
if [[ "$#" == 1 && "$1" == observed-fixture ]]; then
  exec node origin/observed-check.mjs "$target/parents.json" 91b2bdf466a0800649fa638ba45dde8d813fdcd31af71f9202cb499248cb0232 \
    "$r/when-recent.json" "$previous" "${observations[@]}" - - "${fresh[@]}" 10 tenderly \
    "${steps[@]}" "${ninth[@]}" "$t" "$p10" "$w10"
fi
if [[ "$#" == 1 && "$1" == operator-fixture ]]; then
  exec node origin/operator-check.mjs "${fresh[@]}" 10 tenderly "${steps[@]}" "${ninth[@]}" "$t" "$p10" "$w10"
fi
[[ "$#" == 0 ]] || exit 2
node origin/renew.mjs historical "$r/when-recent.json" "$previous" \
  "${observations[@]}" - - "${fresh[@]}" - - 10 tenderly \
  "${steps[@]}" "${ninth[@]}" "$t" "$p10" "$w10"
