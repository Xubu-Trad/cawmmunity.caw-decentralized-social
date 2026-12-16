# Reading 9 · Many voices

Build both sites from the **paired** Reading 7 Lantern Green output at `e01957bcea65713a752452e5475f59dcb17bf183`. Supply a new output path and a full source revision. For a local trial the third argument can be `preview`.

```sh
node sites/crystal-seal/build.mjs "$reading7" "$out" "$(git rev-parse HEAD)"
CHECK_LOCAL=1 WIDTHS="320 390 1440" python3 -B sites/crystal-seal/check.py "$out/preview" "$evidence" chromium webkit firefox
```

Use Node 24 and Python with Playwright and the selected browsers installed. Omit `CHECK_LOCAL` for signed-out HTTPS checks against the two domains. Supply a fresh evidence directory each time. Browser emulation does not certify a physical iPhone.

The first screen keeps the original scene artwork. A native disclosure on the illustration opens the destinations. Escape, a second press, outside interaction and destination navigation dismiss it. Plain reading and reduced-motion preferences take precedence over ornament. The frame choice is local to this browser. The Lantern Green social surfaces and public Whispers notice remain in place. Non-English text is preliminary.

The build verifies the paired inventory, scripts, database bindings and final embedded assets. It never publishes, modifies the database or requests a wallet. Keep both existing projects, access policies and the Journal binding when deploying. Roll back with the previous release of each Worker and its matching assets, retaining the current data.

## Language checks

All 29 interface languages use the local picker on both domains. English is the source. The other 28 are drafts, including the 25 additional catalogs here. No translation is evidence of native-speaker, financial or privacy approval. Public writing stays in its original language unless a reader deliberately uses the existing local translation feature.

Run the browser command above a second time with `ALL_LANGUAGES=1` and a different evidence path. This exercises the native-language picker, direction, language flag, responsive controls, saved choice and return to English. Arabic, Persian, Hebrew and Urdu use right-to-left layout. The language link to the other site uses a fragment.

Keep 707 keys per catalog, preserve interpolation names and protocol quantities, and review changes in context. The built-in check includes equivalent localized units for the 32-megapixel limit. The four original catalogs are inherited from Reading 7 with labels from `labels.json`. Never insert participant text as HTML or send it to a translation endpoint.
