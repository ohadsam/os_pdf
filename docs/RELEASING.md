# Releasing

1. Change code -> `npm run check && npm test && npm run e2e` (+ `npm run journey` at the end of a stage).
2. `npm run bump -- patch|minor|major` (version.json, sw.js, appVersion.js, package.json) -> edit `web/changelog.json` (en + he lines) -> `npm run changelog` -> `node scripts/update-shell.mjs` if files changed.
3. Push the branch (CI: web + android). Push `main` (owner authorised): the `release` job publishes `pdfos.apk` + `pdfos.apk.sha256` as the latest GitHub release (notes = changelog lines) and `pages.yml` deploys `web/`.
4. Verify: CI green, release has both assets and the new version in its title, Pages `version.json` shows it. Then update the store (release-checklist "Store" step).
One-time: Settings -> Pages -> Source: GitHub Actions; Actions -> General -> Read and write permissions. Signing: committed shared key (never rotate: updates would stop working); optional private key via `KEYSTORE_*` secrets (then every phone must reinstall once).
