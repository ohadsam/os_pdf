# Architecture and threat model

## Layers
`ui/*` (screens, only DOM through `h()`) -> state/services (`doc.js`, `templates.js`, `update.js`, `share.js`, `native.js`) -> engines (`pdf/*`, `convert/*`; pure helpers have unit tests) -> `util.js`. Android: `MainActivity` hosts the WebView on `https://appassets.androidplatform.net` (assets = the unchanged `web/` folder); `NativeBridge` is the only JavaScript door.

## Vendored libraries (the one exception to "no dependencies")
Reading and writing PDF, Hebrew fonts and zip files cannot sensibly be hand-written, so five pinned, unmodified libraries live in `web/vendor/` with their licences and a sha256 manifest (`VENDOR.json`, enforced by `vendor.test.js`): pdf.js 4.10.38 (Apache-2.0, legacy build), pdf-lib 1.17.1 (MIT), @pdf-lib/fontkit 1.1.1 (MIT), fflate 0.8.4 (MIT), Liberation Sans 2.1 (SIL OFL). Updating one = copy, run `scripts/vendor-manifest.mjs`, run all tests.

## Reading PDFs safely (threat model)
Untrusted input: every file. Controls: pdf.js runs in a Web Worker; `isEvalSupported:false`, XFA off, no scripting (the API never runs PDF JavaScript), `disableAutoFetch/Stream`, image and canvas pixel caps, file size cap (120 MB) and page cap; the page has no network except `api.github.com` (CSP), so even a hostile PDF cannot exfiltrate; PDF links are not rendered as links; passwords are asked in-app and never stored. "Safe copy" redraws every page as a picture, removing JavaScript, launch actions and embedded files completely.
Writing: pdf-lib builds NEW files; the original bytes are never modified; added text/images come from the person; template data is validated (data-URL allow-list png/jpeg, size caps, control/bidi characters stripped).
Conversions: zip/OOXML are size-bounded while unzipping (zip-bomb guard), XML is parsed by a tiny non-expanding parser (no external entities), OLE2/BIFF/Word-binary readers are bounds-checked and fail cleanly; only PNG/JPEG images are embedded.
Android: WebView with file/content access off, mixed content blocked, navigation limited to the asset origin (everything else opens in the system); bridge methods validate mime types (allow-list), targets, sizes and names (`BridgeLimits`); incoming files are served only from the one URI the sender granted, to our own origin, under an unguessable per-intent id; files are shared through `FileProvider` (cache-only path), never via world-readable files.
Update: GitHub release assets only (`UpdateMath` allow-lists the URLs and redirects), sha256 from the release's `.sha256`, package name, strictly newer versionCode and identical signing certificate are all checked before `PackageInstaller` is asked to install; the system shows its own confirmation.
Permissions: INTERNET - written reason: the update check (`api.github.com`) and the APK download (`github.com`); the page is CSP-locked. REQUEST_INSTALL_PACKAGES - only for the verified self-update.

## 0.2.0 additions (security notes)
HTML input is parsed with `DOMParser` into an inert document (no script, no fetching); only text structure, tables and `data:` PNG/JPEG pictures are kept, everything else (script, style, iframe, forms, remote images, event attributes) is dropped; generated HTML has its own `default-src 'none'` CSP and no script. Markdown never produces HTML: raw tags are shown as text, links are printed, pictures only from `data:` PNG/JPEG or the draft's own picture table. The pptx reader goes through the same bounded unzip + non-expanding XML parser and keeps only PNG/JPEG pictures; the .ppt reader is bounds-checked and text-only. Printing builds a print-ready PDF locally (`pdf/print.js`); the Android bridge `printPdf` checks size, `%PDF` signature and the paper name. Text layout (`pdf/textlayout.js`) is shared logic for the saved PDF, so what you see is what is written. Global search is local and reads only the open file's text layer.

## Data
`localStorage` keys `pdfos.*`: `lang`, `theme`, `autoUpdate`, `seenVersion`, `lastCheck`, `skipVersion`, `templates` (<= 40 items, images <= 260 KB, each sanitised on read). Nothing else is persisted; the open document lives in memory.

## Update flow
Android: `update.js` asks `GET /repos/ohadsam/os_pdf/releases/latest` (name `vX.Y.Z (build N)`, body = `- en:`/`- he:` lines cut from `web/changelog.json` by CI) -> newer? banner + sheet with notes -> `NativeBridge.startUpdate()` -> `Updater` downloads `pdfos.apk` + `.sha256`, verifies, installs; progress via `pdfos-update` events. Browser: `version.json` + `changelog.json` (network-first) -> service worker refresh + one reload. What's New: shown once after an update (never on first run).

## Known limits
Hebrew text in PDFs we write is drawn in visual order with an embedded font: it displays correctly, but some extractors return it reversed (ActualText planned). `.doc` and `.xls` readers give text/tables only; scanned PDFs have no text to convert; encrypted files are opened through a flattened copy for editing; pages with `/Rotate` are supported, annotations/forms of the original are kept but not edited.
