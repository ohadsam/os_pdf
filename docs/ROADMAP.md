# Roadmap and suggestions

Done in 0.1.0: see CONTEXT. Suggested next (owner picks; none started):
1. **Merge / split / reorder / rotate / delete pages** - the most requested PDF tools; pdf-lib already supports it. (next)
2. **Fill AcroForm fields natively** (real form fields, checkboxes) instead of overlay text.
3. **Scan to PDF** with the camera (edge detection, B&W filter) and **OCR** for scanned files (so "to Word" works on scans).
4. **Highlight, draw, shapes, checkmarks, redaction (black boxes that really remove text)**.
5. **Password protect / unlock**, and an optional **app lock** (biometric) for the templates.
6. **Compress** (smaller for WhatsApp), **reduce size before sending**.
7. **Search inside a PDF** and a text layer (select + copy); **bookmarks** and "go to page".
8. **Text that stays searchable in Hebrew PDFs we create** (ActualText markup).
9. **Signature by typing** (several handwriting fonts), **initials** template, a **date stamp**.
10. **Backup / restore of templates** (encrypted file), **batch sign** many files, **share-to from Gallery** (done for files), **home-screen widget** "last file".
11. **Annotate shared documents with a QR/link**? (needs a server: not planned).

## Second round of suggestions - status after 0.3.0
Done (0.3.0): merge / split (extract) / reorder / delete / rotate pages; highlight, underline, strike-through, pen; search hits highlighted on the page; page numbers, header/footer, watermark; compress to a smaller file; real redaction (black-out flattens the page); camera scanner with clean-up (levels + Otsu); "protected mode" and a warning for scripts / launch actions / attachments; a first-run tour; larger text and high contrast; night reading; italic font; writer templates (letter, CV, invoice, notes, checklist, report); template backup/restore (file, no cloud); local diagnostics; fuzz tests for every reader; SBOM (CycloneDX) attached to each release; side navigation panel with contents and thumbnails (also covers the tablet layout need).

Not done, and why:
- **OCR for scanned PDFs (Hebrew + English)**: needs a ~15 MB WebAssembly engine plus language data, and a CSP relaxation (`wasm-unsafe-eval`, a worker). Worth doing as its own change with the owner's approval of the extra size and the weaker CSP.
- **Password protect / remove password**: the vendored pdf-lib cannot encrypt; a safe copy (More -> Safe copy) already produces a password-free file.
- **Fill real AcroForm fields natively and flatten**: auto-fill places text at the field positions instead; native fields need pdf-lib form APIs and test files from real forms.
- **PAdES signature verification / signing with Android Keystore, biometric lock, native `PdfRenderer`**: need Kotlin that CI alone can compile and a phone to test; planned for a dedicated Android change.
- **Worker offload with cancel**: conversions already show progress; moving them to a worker needs the vendored libraries loaded inside it (CSP `worker-src`).
- **Haptics, home widget, voice dictation**: haptics need the VIBRATE permission; a widget is Android-only work; dictation would send audio to the system speech service (privacy decision for the owner).
- **Illustrations / animations from ChatGPT**: still waiting for the design files (`docs/prompts/PDFOS_DESIGN_ASSETS_PROMPT.md`).
- **Real-device tests (Firebase Test Lab)**: needs a Google Cloud project and credentials from the owner.
- **Reproducible builds and per-user signing keys**: the repository still ships one shared, documented signing key (owner's decision); rotation would break updates for installed copies.
- **Recent files list, undo across sessions, drag a page between files**: the app deliberately keeps no copy of the person's files; a list of names without the files would not help.

## Third round - status after 0.4.0
Done (0.4.0): document scanner (live outline, auto capture, straightening, shadow removal, sharpening, many pages, PDF/PNG) with Worker offload and cancel; Scan button, Android widget and shortcut; native AcroForm filling; read aloud; haptics; OCR (Hebrew + English, vendored Tesseract, no CSP change needed); compare versions; tamper-evident seal (detached ECDSA signature, device key) and optional phone-lock gate (BiometricPrompt, Android); voice typing (system speech service, opt-in per use); sign-and-send flow; smart output names; stricter CSP (`default-src 'none'`); per-document text cache; manual Firebase Test Lab workflow (`.github/workflows/device-tests.yml`, needs the owner's Google Cloud project).

Still not done, and why:
- **Full PAdES / CMS digital signatures inside the PDF**: the seal is a detached signature, not an in-file one; a legally recognised signature needs a certificate authority and a decision on the trust model.
- **Password protect / encrypt**: the vendored pdf-lib cannot encrypt.
- **Worker offload for the document converters** (docx, xlsx...): scanning and OCR run in Workers with cancel; the converters are fast enough and share DOM-free code but would need each library loaded in the worker.
- **ChatGPT illustrations and animations**: waiting for the files (`docs/prompts/PDFOS_DESIGN_ASSETS_PROMPT.md`); the icon is still the placeholder.
- **Real-device test results**: the workflow exists but has never run; it needs `GCP_SA_KEY` and `GCP_PROJECT` from the owner.
- **Per-user signing keys / reproducible builds**: the shared documented key stays so installed copies keep updating.
- **Tablet two-pane layout**: the side panel covers navigation; a dedicated two-pane mode was not built.

