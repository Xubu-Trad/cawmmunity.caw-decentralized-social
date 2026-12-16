# Reading 8 · Crystal seal

Build both sites from the **paired** Reading 7 Lantern Green output at `e01957bcea65713a752452e5475f59dcb17bf183`. Supply a new output path and a full source revision. For a local trial the third argument can be `preview`.

```sh
node sites/crystal-seal/build.mjs "$reading7" "$out" "$(git rev-parse HEAD)"
CHECK_LOCAL=1 WIDTHS="320 390 1440" python3 -B sites/crystal-seal/check.py "$out/preview" "$evidence" chromium webkit firefox
```

Use Node 24 and Python with Playwright and the selected browsers installed. Omit `CHECK_LOCAL` for signed-out HTTPS checks against the two domains. Supply a fresh evidence directory each time. Browser emulation does not certify a physical iPhone.

The first screen keeps the original scene artwork. A native disclosure on the illustration opens the destinations. Escape, a second press, outside interaction and destination navigation dismiss it. Plain reading and reduced-motion preferences take precedence over ornament. The frame choice is local to this browser. The Lantern Green social surfaces and public Whispers notice remain in place. Non-English text is preliminary.

The build verifies the paired inventory, scripts, database bindings and final embedded assets. It never publishes, modifies the database or requests a wallet. Keep both existing projects, access policies and the Journal binding when deploying. Roll back with the previous release of each Worker and its matching assets, retaining the current data.
