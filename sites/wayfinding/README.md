# The compact header and the Old King

## Current social surface

The [Lantern Green build](../lantern-green/README.md) is the final paired website stage. Use its revision, embedded-asset checks and social regression suite for the published interface. The instructions below reproduce the earlier Reading 7 inputs. Website publication is separate from funded protocol acceptance.

These are website review candidates. The public trial is on hold. Nothing here deploys a site, opens a wallet or sends a transaction.

| Edition | Base | Intended use |
|---|---|---|
| UI 1.1 | The English pages from the deployed pair | A presentation update for either domain. The globe describes the English edition and links to draft translations. The existing host code, profile service and database layout are unchanged. |
| Reading 7 A | Reproduced Reading 6 | Multilingual preview for the first domain to change. Links to a legacy partner carry no language marker. |
| Reading 7 P | Reproduced Reading 6 | Paired preview with language-aware links to a compatible partner. |

The original English draft at `8bada09622` is superseded. Its Whispers room exposed a nested complementary landmark at phone and desktop widths. UI 1.1 keeps room, post and explanation prompts in reading order as notes, like the multilingual interface. This changes the markup in the two local scripts. It does not change the API or the database. Rebuild and verify the entire candidate after the change.

The phone menu keeps four direct links and a **More** control. Fees opens the actual example, including when coming back from a thread. In the guide, **More** holds the glossary, proof tools and source. The shortcuts follow the illustration. The signet uses the original CAW mask, highlighted in the chosen accent. The quiet trace is limited to hover and respects reduced motion.

**The Old King** is an additional preset. Try `?theme=king`. The two original illustrations interpret the [tablet verse](https://github.com/Xubu-Trad/caw-lab/blob/canon/layers/R1-010_friderici_poem_coords/EVIDENCE/poem.txt). The Journal shows the king among cedars and clay tablets. In the guide a younger face looks out from the mirror. This is an artistic interpretation. It establishes no new solution or authorship. Original presets, personal banners and unlocks are preserved.

## Build locally

Start with a clean LF checkout of this revision. Use Node 24.20.0, Python 3.10.12, the locked packages and browser setup in the [reading guide](../reading/README.md). Use the same Node and Python versions for a second build. The website source must match the revision in the page stamp. Use a fresh directory for each run.

```sh
set -eu
r=$(mktemp -d)
g=sites/wayfinding
rev=$(git rev-parse HEAD)
test -z "$(git status --porcelain -- sites)"
node sites/build.mjs
bash sites/reading/rebuild.sh "$r/base"
node sites/reader-review/separate.mjs "$r/base/preview" "$r/original-first"
node sites/agency/artwork.mjs "$r/base/preview"
node --test "$g/review.test.mjs"
node "$g/build.mjs" english sites/dist "$r/english" "$rev"
for variant in first paired
do
  node "$g/build.mjs" "$variant" "$r/base/preview" "$r/$variant" "$rev"
done
node "$g/review.mjs" "$r" "$r/forms"
node "$g/workers.mjs" "$r" "$r/rehearsal"
python3 -B "$g/delivery.py" "$r" "$r/rehearsal/pages"
```

For each mode compare the two `release.json` files, preview inventories, workers and host sources byte for byte. Each build checks every file listed in its fixed parent inventory and verifies both new WebP files separately. The original illustration register stays fixed at 183 paths and 67 hashes. The two new images add four delivered paths and two hashes. The immutable R6 manifests and tests stay in their original directories.

## Browser and recovery checks

All stateful tests use generated identities on a temporary local server. They never write to a hosted Journal. Use the SHA-256-pinned axe file from the [review setup](../reader-review/README.md) in `CAW_AXE`. To keep test output manageable, store the captures outside the repository.

```sh
python3 -B "$g/illustrations.py" "$r/english"
for mode in english first paired
do
  python3 -B "$g/coverage.py" "$r/$mode" "$r/$mode-access.json"
  python3 -B "$g/coverage.py" "$r/$mode" "$r/$mode-touch.json" --touch
  for browser in chromium firefox webkit
  do
    python3 -B "$g/qa.py" "$r/$mode" "$r/$mode-$browser.json" "$browser"
    if test "$mode" != english
    then
      python3 -B sites/reading/screens.py "$r/$mode/preview" "$r/screens-$mode-$browser" "$browser" --widths 320 375 390 820 1280 1440
      python3 -B sites/reading/flow.py "$r/$mode/preview" "$r/flow-$mode-$browser" "$browser"
      python3 -B sites/reader-review/next_focus.py "$r/$mode/preview" "$r/focus-$mode-$browser.json" "$browser"
    fi
  done
done
for browser in chromium firefox webkit
do
  python3 -B "$g/delivery.py" "$r" "$r/rehearsal/pages" --engine "$browser" --out "$r/capture-$browser"
done
```

The English illustration adapter runs the previous tests on a temporary copy. It adds the King to the roster and checks both measured paintings, retains the old sheet checks and uses More before clicking a collapsed link. The first adapter expected 55 images and tried to decode a nonexistent composite for the King. The corrected check requires all 57 individual images at each width and the same 35 sheets.

Use the [staggered tests](../reader-review/STAGGERED.md) with the newly captured pages for the link matrix. The deliberately incompatible P-to-legacy path is a negative control. Keep it out of the release sequence. The ten local sequences in `workers.mjs` each start, change version, roll back and move forward with generated rows. The worker pins for the original pair stay fixed. The new checks bind each served index to its own mode and revision. Rollback preserves later records.

## Translation review

The shared inventory has 985 strings per complete catalog. Review 91 priority passages, including the 66 original passages. The full draft languages are Japanese, Persian and Spanish. In `contributions.json` there are 19 suggestions per additional language. These do not appear as available translations. Brazilian Portuguese is a regional proposal under the existing Portuguese entry. The register keeps 29 entries. The generated forms also request local language preferences in Burkina Faso and India.

The review packet binds the site, stage, edition, worker, revision, catalog and inventory. `checkPair` compares scope and requires two distinct review references, complete native decisions and the separate bilingual decisions. A matching form cannot authenticate a reviewer. Confirm both reviews independently. The existing production gate stays closed.

## Before any release

Confirm the project, exact saved source and archive, current audience and partner, rollback version and applicable approvals. Apply the [Journal recovery checklist](../reader-review/RESTORE.md) before changing it. Physical iPhone and Mac Safari with VoiceOver need separate records. Record signed-out HTTPS results after any authorized switch. Keep private records and credentials outside the repository. No release may use the highest draft number as a substitute for its verified identity.
