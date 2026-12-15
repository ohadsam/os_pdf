# Testing

`npm run check` (syntax, banned APIs, CSP/SW consistency) · `npm test` (node:test unit tests) · `npm run e2e` (Playwright, ONLY="part of name" for one step) · `GUIDE_DIR=web/art/guide npm run journey -- <dir>` (screenshots he+en + guide pictures; open the images and LOOK).
Unit (`tests/unit`): convert (csv, xlsx, xls, doc, docx, xml, docx writer, type sniffing, corrupt input), pdflogic (bidi, layout, field detection), templates (sanitising, limits, wipe), update (versions, release notes), i18n (he/en parity, every used key exists, dynamic keys), vendor (sha256 pinning + licences), version + CHANGELOG sync, docs file map.
E2E (`tests/e2e/smoke.mjs`; also Hebrew alignment read back from the saved PDF, style/resize/duplicate/save-as-template/tap-to-place, auto-fill with no templates, HTML, print, global search, the Markdown writer, md/ppt/pptx): boot + RTL + 320 px + axe (he/en, light/dark), viewer render (non-blank canvas), bad files, editor (text, drag, signature, undo, save a new PDF and read its text back), auto-fill on a Hebrew+English form, every conversion (docx, doc, xlsx, xls, csv, merged pictures, Hebrew survives), PDF -> docx/png/safe copy, share through a fake bridge (WhatsApp/e-mail/SMS/save), templates CRUD + corrupt storage, update (browser path, Android path with progress events, auto banner + skip), What's New once, all screens axe, CSP/eval/network audit, 60-page lazy rendering.
Phone-only (cannot be proven here): the real installer, real WhatsApp/SMS targets, open-with from other apps, hardware back, performance on low-end devices. Kotlin compiles + JVM tests run in CI only.
Fixtures come from `scripts/make-fixtures.py` (python-docx, openpyxl, LibreOffice). Gotchas: `addInitScript` applies on the next load; CSP forbids `addScriptTag` (use `evaluate`); inline-script probes log a CSP console error on purpose (removed from the error list in that step).

## 0.3.0 tests
Unit: outline resolution, markdown scan bounds, page building/ordering/rotation (`organize`), scan maths (levels, Otsu), SBOM, seeded fuzzing of doc/xls/ppt/docx/xlsx/pptx/zip/xml/markdown/csv/risk scan. E2E steps: `nav` (side of the panel per language, contents, thumbnails, swap, widen/drag, hide/show, persistence, phone drawer, axe), `comfort` (larger text/contrast, template backup/restore, active-content warning, protected mode, first-run tour, diagnostics), `marks` (five mark tools; black-out removes the text from the saved file), `pages` (organise, extract, merge tile, page numbers + watermark text read back, smaller file, scan), `italic` (font names read back from the saved PDF), writer templates + night reading.

## 0.4.0 tests
Unit: `docscan` (synthetic photographed page: corners found, straightened, shadow removed), `acroform` (text/Hebrew/checkbox/radio/dropdown/flatten round-trip), `speak` (language pick, chunking), `seal` (create/verify/tamper), compare + smart names (`pdflogic`). E2E steps: scanner with a fake camera (y4m made by `tests/helpers/scene.js`: live outline, auto-capture, edges, 2 pages, modes, PDF + PNG), forms, read aloud, OCR, and `more` (compare, seal + verify, sign-and-send, voice typing stub, strict CSP). Phone-only: camera permission flow, widget and launcher shortcut, BiometricPrompt, RecognizerIntent, vibration, Hebrew TTS voice. `.github/workflows/device-tests.yml` can run a Robo test on real devices (needs `GCP_SA_KEY`, `GCP_PROJECT`).

## 0.5.0 tests
Unit: page layout (A4 portrait/landscape, fit/fill, auto), manual adjust, quality advice (sharp vs blurred, dark, shadow, angle, no page). E2E step `polish`: pictures to PDF without scan advice, reorder, Letter landscape read back from the saved PDF, retake with a photo (advice shown), Print on the result, polish a PDF and the viewer's Polish the pages. Real-phone only: how the advice thresholds feel on real photos.

## 0.5.1 tests
E2E `desktop`: default language/direction, translated skip link and menu label, 1440 px home (hero art pair follows dark mode, no overflow, axe), manifest fields. A throw-away crawl of every route in Hebrew listed any Latin words (only brand/technical terms remain).

## 0.6.0 tests
Unit: `pdftools` (remove personal details, trim margins incl. rotated pages, OCR word shapes), `perf` (scanner maths time, first-load weight, precache size), `docscan` (two sides on one page). E2E: `convenience` (recent files, shortcuts, multi-picture drop, both sides, quick looks, privacy + delete-all) and `pdf tools` (clean copy, trimmed copy, searchable text layer Hebrew + English, writer templates); `ocr` now also reads the text layer of a real searchable copy.

## 0.6.1 tests
Unit: deep risk scan finds a name hidden in a deflated stream (and none in the clean sample). E2E `polish` step: a sideways swipe on the scanned page moves to the next page.

## 0.6.2 tests
E2E `android share` (incl. a long file name at 320 px and the "Scan with pdfOS" entry): the shell's incoming list (several pictures -> picture-to-PDF screen with 2 pages; one PDF -> viewer), with the own-origin fetch stood in for. Kotlin `BridgeLimitsTest` bounds the number/size of shared files (compiled in CI only; the share intent itself needs a real phone).

## 0.6.3 tests
See `android share` above (long name at 320 px, scan entry). The manifest filters and the system chooser need a real phone.

- 0.7.0: unit test for Hebrew pptx cleaning/layout/group scaling (`convert.test.js`); e2e covers the writer toolbar, edit original text, split/images/shrink, private open, compare boxes, 100-page performance.
