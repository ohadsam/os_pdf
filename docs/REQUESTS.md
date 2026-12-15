# Requests ledger (owner's requests and their status)

| # | Request (2026-12-13) | Status |
|---|---|---|
| 1 | New app "pdfOS" on repo os_pdf, simple, accessible, native-feeling on Android; built with the app-development skill, with a release-checklist like the other apps | Done (PWA + Android shell, skill copied, checklist specialised) |
| 2 | A store record + a designed entry in "OS APPs & Downs" | Done (catalog entry `pdfos`, screenshots from the journey; icon is a placeholder until ChatGPT assets) |
| 3 | In-app update: detect a new version, download and install it from inside the app | Done (Updater.kt + update.js; installer/real download need a phone check) |
| 4 | An up-to-date What's New | Done (changelog.json single source: sheet after update, update box, release notes) |
| 5 | All of the above made permanent defaults in the skill for every app | Done (skill: references + templates; see CHANGELOG of the skill section) |
| 6 | Structured, detailed ChatGPT prompt for logo/icons/animations | Done: `docs/prompts/PDFOS_DESIGN_ASSETS_PROMPT.md` (pending: owner returns assets) |
| 7 | View PDFs in a structured, simple, fast, secure way, protected from exploits | Done (pdf.js sandboxed config, worker, CSP, caps, safe copy) |
| 8 | Edit PDFs: add text and signature to an existing file, save as new | Done |
| 9 | Convert doc, docx, png to PDF and back | Done (docx/doc/png/jpg -> PDF; PDF -> png/jpg/docx/txt; doc/docx text-quality limits documented) |
| 10 | Export/send by WhatsApp, e-mail, SMS | Done (native attach; browser fallback); real-device check pending |
| 11 | Secure, fast, simple app with templates (signature, picture, fixed text, date, e-mail, phone), detection of places to fill, auto-complete suggestions, template management | Done (templates screen, auto-fill) |
| 12 | Suggest more features | Done: `docs/ROADMAP.md` |
| 13 | Build step by step, smartly | Done (stages in ROADMAP/CHANGELOG) |
| 14 | (mid-task) Add conversion of csv, xlsx, xls to PDF | Done (xlsx/xls/csv -> PDF tables, Hebrew RTL aware) |
| 15 | Full Hebrew support and correct text alignment | Done (0.2.0): per-paragraph direction, Hebrew right-aligned in the editor and in the saved PDF, align left/centre/right, tested by reading the saved PDF back |
| 16 | Auto-detect fields + suggest templates, or (without templates) offer a text box / signature / picture; all editing powers (font size, style, resize, move, duplicate) and save as template | Done (0.2.0): `ui/place.js`, `ui/format.js`, resize handle, duplicate, save as template, tap-to-place; generic "Label:" + underscore blanks |
| 17 | Hebrew + English fully, Hebrew default, changeable in settings | Done (language switch in the top bar and Settings; he/en parity test) |
| 18 | Global search (features, specific text in the app, templates); also a rule of the app skill | Done (0.2.0): `ui/search.js`, `search.js`, `searchIndex.js`; skill reference `global-search-and-guide.md` |
| 19 | Keep a maintained user guide (also a skill rule) | Done: in-app guide + `docs/USER_GUIDE.md` updated per change; test that every guide step and every search feature has both languages; skill rule added |
| 20 | HTML -> PDF and PDF -> HTML | Done (0.2.0): inert DOMParser, scripts/remote content dropped; PDF -> standalone script-free HTML |
| 21 | Printing: layouts, quality, size, colour | Done (0.2.0): paper, orientation, n-up, colour/gray/B&W, quality dpi, margins, scale, page range, border; Android print dialog via `PdfPrintAdapter`; browser opens the print-ready PDF |
| 22 | Create a clean PDF with formatted text and pictures and save it from the app | Done (0.2.0): New document (Markdown-based writer with buttons, preview, draft kept on device) |
| 23 | Full md support: write, design, convert, view; md <-> styled PDF | Done (0.2.0): `convert/markdown.js`, writer + preview, md -> PDF, PDF -> md (headings by text size) |
| 24 | pptx/ppt -> PDF and back | Done (0.2.0): pptx slides drawn with boxes/pictures/Hebrew; .ppt text only; PDF -> pptx as one picture per slide |
| 25 | At the end: suggest more upgrades in every area | Done: `docs/ROADMAP.md` (second round) |
26. (2026-12-14) Run security-review and code-review. **done (0.3.0)**: manual review of the new surfaces; found and fixed a freeze on huge bracket lines in the Markdown link scan, an object-URL leak in the preview, and a missing picture-size (decompression bomb) guard; fuzz tests added for every reader. An independent reviewer agent then found and we fixed: black-out left the old page content in the file (now a fresh document is built), per-page copying multiplied shared fonts/pictures when organising, long pen strokes were cut, a stray text box on tap while marking, template import ignored a full storage, scan memory caps, search-hit and stamp overlaps. Known limits kept: password-protected files cannot be organised/stamped (open as safe copy first), the active-content scan is best effort.
27. (2026-12-14) Pages are deployed from `main`. **done**: the owner changed the Pages environment; CI deploys from `main`.
28. (2026-12-14) Implement all the suggested upgrades one after another. **done (0.3.0)** for everything feasible - see the status list in `docs/ROADMAP.md`; the rest is listed there with the reason.
29. (2026-12-14) A navigation side panel with the table of contents: Hebrew on the right, English on the left, expandable, movable, can be hidden completely. **done (0.3.0)**: `ui/sidebar.js`, contents + page thumbnails, resize by buttons/drag/keys, swap side, hide/show, remembered; drawer on phones.
30. (2026-12-14) Camera scanner: automatic page detection, straightening, fitting, many pages, shadow removal and sharpening so it looks scanner-made; save as PDF or PNG; a special button, menu shortcut and a home-screen widget. **done (0.4.0)**: `convert/docscan.js` + `ui/scan.js`, Scan in the bottom bar and on Home, Android shortcut + `ScanWidget`, tests with synthetic photos and a fake camera.
31. (2026-12-14) Native AcroForm, read aloud and vibration. **done (0.4.0)**: `pdf/acroform.js`, `ui/formfields.js`, `speak.js`, `haptic.js`.
32. (2026-12-14) Give the full ChatGPT design prompt. **done**: `docs/prompts/PDFOS_DESIGN_ASSETS_PROMPT.md` (printed in the reply).
33. (2026-12-14) Implement every other suggestion; run the release checklist at the end of each stage with emphasis on comfort, simplicity, looks, speed, security, correctness and reuse. **done (0.4.0)** except the items listed with reasons in `docs/ROADMAP.md`: OCR, compare, seal + phone lock, voice typing, sign-and-send, smart names, strict CSP, device-test workflow, text cache.
34. (2026-12-14) Polish existing documents and scans (sharpen, colours, crop, fit, page size), rescan one page, scan-quality advice and auto-improve, shadow removal, share/print; pictures and screenshots to PDF easily. **done (0.5.0)**: scanner screen reused for imports (`importFlow`, `polishOpen`), `assess/advice/layoutPixels/adjust` in `docscan.js`, Print button on results.
35. (2026-12-15) Design assets from ChatGPT integrated; full Hebrew + default; PWA works on desktop. **done (0.5.1)**: `web/art/brand/`, `ui/art.js`, adaptive icon, desktop hero layout, Hebrew audit (skip link, menu label), desktop e2e step.
36. (2026-12-15) Use the remaining illustrations and the 8 feature icons on screens. **done (0.5.2)**: icons `fView/fEdit/fSign/fPic/fConv/fSend/fTpl/fSafe`; art on search, convert, scanner no-camera, update offline, What's New, home drop zone.
37. (2026-12-15) Implement the follow-up suggestions (except Arabic/Russian and real-file/real-device test suites): recent files + last page, shortcuts, multi-drop, searchable PDF, ID card page, quick looks, remove personal details, trim margins, legal templates, privacy + delete all, voice picker, threat model, performance budgets, page transitions. **done (0.6.0)**. Not done (reasons in the report): password protection and PAdES (no vetted library), converter Worker offload, scanner draft autosave and swipe, deep scan of compressed PDF streams, per-target compression presets, extra guide screenshots, page-flip / signature-draw animations.
