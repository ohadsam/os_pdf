# pdfOS - instructions for Claude

Start with `docs/CONTEXT.md` (product, status, file map, rules). Then follow `.claude/skills/release-checklist/SKILL.md` for every change (owner's standing rules, five reviews, tests, docs, **store catalog update**, ship to `main`).
The reusable method is `.claude/skills/app-development/SKILL.md` (pipeline, in-app update, What's New, sharing, design assets, store registration).
Keep `docs/CONTEXT.md`, `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `web/changelog.json` (then `npm run changelog`), `docs/USER_GUIDE.md`, `docs/REQUESTS.md` and the in-code file map current in the same change that alters them.

## App specifics
- Audience and context of use: the owner, family and friends, mostly on an Android phone, often non-technical: big targets, short kind wording, one primary action per screen.
- Core activity: open a PDF -> read -> (optionally) add text / signature / picture -> save as a NEW file -> send by WhatsApp / e-mail / SMS. Also convert Word, pictures, Excel, CSV to PDF and PDF to pictures / Word / text. Nothing may be lost when leaving the editor (additions live in memory until the file is closed); saved templates persist on the device.
- Languages: Hebrew first (RTL), English equal; Hebrew text is also drawn correctly INTO the PDFs it writes (visual order, embedded font).
- Data and privacy: no server, no account, no analytics. Files never leave the device except when the person sends them. Templates (signature, details, stamps) stay in localStorage on this device, size-capped, sanitised, one button wipes them.
- Online services allowed (CSP `connect-src 'self' https://api.github.com`): ONLY the update check (latest release + notes). The APK download is done natively from github.com. Can be turned off in Settings.
- Security rules (owner-confirmed): never execute anything from a PDF (pdf.js with eval/XFA off, parsed in a worker, no network from the page); every file is untrusted input (size caps, zip-bomb limits, sanitised names); updates install only after sha256 + same package + newer versionCode + same signing certificate; "safe copy" flattens a PDF to pictures.
- Owner-confirmed rules: name "pdfOS"; footer/About say all rights reserved, all images are AI-generated, contact for problems; design assets come from ChatGPT prompts (`docs/PENDING_CHATGPT_PROMPTS.md`); screenshots come from the tests; this app is registered in the store "OS APPs & Downs" and every release updates it.
- Native capabilities used: file chooser, "open with / share to", FileProvider sharing (WhatsApp, mail, SMS, chooser), MediaStore Downloads, PackageInstaller (self-update). Permissions: INTERNET (update check + APK download), REQUEST_INSTALL_PACKAGES (self-update only).
