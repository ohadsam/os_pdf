# In-app update, new-version detection and What's New - DEFAULT for every app (owner's rule, 2026-12-13)

Every new app ships these three together from version 0.1.0; they are not optional features. Reference implementation: **pdfOS** (`ohadsam/os_pdf`); copy from `templates/` (files below) and replace `REPO`, `APK_NAME`, the event name `<app>-update` and the storage prefix.

## 1. One source of truth: `web/changelog.json`
`[{ "v": "0.2.0", "date": "2026-12-20", "en": ["..."], "he": ["..."] }, ...]`, newest first, user-facing bullets only (short, no implementation detail).
`node scripts/make-changelog.mjs` writes `docs/CHANGELOG.md` from it (`npm run changelog`); `--check` fails when stale (unit test); `--notes <v>` prints the release-notes lines `- en: ...` / `- he: ...` which CI puts in the GitHub Release body. The in-app What's New sheet, the update box and the release notes therefore can never disagree. Tests: every version in `version.json` has an entry in both languages; CHANGELOG.md is fresh.

## 2. Detect a newer version (`templates/web/update.js`)
* Android (native bridge present): `GET https://api.github.com/repos/<owner>/<repo>/releases/latest` (CSP `connect-src 'self' blob: https://api.github.com`, nothing else); version from the tag/title (`versionOf`), `isNewer(latest, running)`, notes via `parseNotes(body)` -> `{en[], he[]}`.
* Browser: fetch `version.json` + `changelog.json` with `cache: 'no-store'` from the site itself and compare with the running version.
* Automatic check on start (at most once a day, `getLastCheck`), switchable in Settings ("check for updates automatically", default ON), and a manual "Check now". "Skip this version" is remembered. A banner (never a modal over work in progress) offers "What's new" + "Update".
* States and texts: checking, latest, newer (with notes), downloading + progress, verifying, installing, needs-permission, done, each error with the manual link. UI: `templates/web/updateUi.js` (a live box that listens to the `<app>-update` event).

## 3. Install it as an UPDATE (Android, `templates/android/Updater.kt`, `UpdateMath.kt`)
Pipeline, each step verified, any failure leaves the installed app untouched:
1. URL allow-list (`https://github.com/<owner>/<repo>/releases/...` only) and redirect allow-list (github.com + `*.githubusercontent.com`/objects hosts), size cap.
2. Download `<app>.apk` + `<app>.apk.sha256` into app-private cache; compare SHA-256.
3. `PackageManager.getPackageArchiveInfo(..., GET_SIGNING_CERTIFICATES)`: same package name, `versionCode` strictly newer (`UpdateMath`), **same signing certificate** as the running app.
4. `PackageInstaller` session (`USER_ACTION_REQUIRED` flow, `REQUEST_INSTALL_PACKAGES` with a written reason; if "install unknown apps" is off, send the person to that Settings page and return). Data stays (same applicationId + key).
5. Progress/events to the page as `<app>-update`; `cancelUpdate()`; `UpdateMathTest` JVM tests (version compare, allow-lists, hash format); fake-bridge e2e for the page side.
* Release job publishes `<app>.apk` and `<app>.apk.sha256` with a **stable name** (`releases/latest/download/<app>.apk`) and notes from `make-changelog --notes`. Never rename the APK between versions.
* Browser path: the service worker (`scripts/update-shell.mjs` regenerates the SHELL list; `version.json` and `changelog.json` network-first; skipWaiting + clients.claim; one loop-guarded reload). The WebView app must not register the worker.

## 4. What's New (`templates/web/whatsnew.js`)
Sheet with the version's bullets from `changelog.json` (current language), "earlier versions" collapsed. **Shown once after an update** (`seenVersion` in storage; compared with the running version) and **never on the very first run** (just record the version). Always reachable from Settings/About and the guide. A test seeds `seenVersion` to an older value and checks: shown once, not again after reload, not on first run.

## 5. Checklist for the new app
`web/changelog.json`, `scripts/make-changelog.mjs`, `scripts/update-shell.mjs`, `web/js/update.js`, `ui/updateUi.js`, `ui/whatsnew.js`, store keys (`autoUpdate`, `lastCheck`, `seenVersion`, `skipVersion`), Settings toggle, `Updater.kt` + `UpdateMath.kt` + tests, manifest permissions with reasons, CI release job (notes + sha256), unit tests (parseNotes, isNewer, changelog fresh), e2e steps (browser path, Android path via fake bridge, banner + skip, What's New once), docs (ARCHITECTURE security section, USER_GUIDE "updating").
