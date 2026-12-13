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
