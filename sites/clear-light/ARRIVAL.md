# Keep the Journal heading in view while posts arrive

The public Journal first renders a heading, loading status and navigation. It fills in the post list after receiving the guest response. In a 390px Chrome window set to Japanese, arriving from the guide with a saved Dream theme placed the Journal heading about 504px above the screen. The site was in guest mode. The link, language, theme and public response were all correct.

I repeated the trip with the two local Workers and fictional posts. The browser moved 5,948 pixels down the page as the discussion filled in. Keeping only the lower navigation out of scroll anchoring failed. Changing the root anchor while loading also failed. Reserving one small viewport for the actual loading message kept the title visible. A 37px jump to the fragment still clipped the top of the menu. Scroll margin on the two reader sections solved the remaining problem. The change uses [two CSS rules](arrival.css). The loading rule stops matching when content or an error replaces the status. There is no timer, forced scroll, global anchor override or JavaScript change on the website.

## Reproduce

Start from the exact [Reading 16 build inputs](README.md#local-reproduction). Use fresh directories. Preserve the release comparison independently. This command only prepares local artifacts.

~~~sh
s=sites/clear-light
node "$s/build.mjs" base15 original 269598db3915c4a3ae12e79e2d8f4f32befe12cc
node "$s/build.mjs" original candidate preview --arrival
PAIR=candidate node --test "$s/isolation.test.mjs"
python3 "$s/arrival.py" candidate arrival-report.json
~~~

For the release replace `preview` with the full revision containing this fix. The builder checks the earlier release manifest, hashes every source asset and allows only the two version-stamped pages and the reading stylesheet per site to differ. The server logic, login scripts, database layout, image files, presets and other scripts must stay byte-identical.

The [arrival check](arrival.py) uses the loopback fixture with a delayed response, 12 preset cases per engine, and four sizes and languages distributed across those cases. It observes the location before any manual scroll. It checks that a visitor has guest controls, the title and top controls are in view, the screen frame has four visible edges, and a subsequent manual scroll persists. It never signs in. Passing browser dimensions cannot establish physical iPhone or iPad behavior.

To check publicly served copies after publication, point `RELEASE` to the exact stamped candidate.

~~~sh
node "$s/paired-links.mjs" "$RELEASE" navigation.json chrome msedge
~~~

The guide opens the Journal and the Boards directory. The community site links back to account proofs. Check the theme, language, target text and Back action. The public Boards directory lists destinations. There is no reason to request a personal feed there. The signed-out Journal must obtain a fresh public response without requesting a private view. A real provider sign-in and the separate-device report are outside this check.

Revert to Reading 16 only if necessary. Earlier versions lack at least one of the current identity guards. Recheck both existing sites, their users and the handling of open tabs. Do not restore or replace the live Journal database.
