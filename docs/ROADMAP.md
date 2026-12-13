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

## Second round of suggestions (2026-12-14)
**Functional**: merge/split/reorder/delete/rotate pages with thumbnails; highlight, underline, strike-through and free drawing (pen) annotations; search with highlighting inside the viewer; fill real AcroForm fields natively and flatten; OCR for scanned PDFs (on-device, Hebrew + English) so search, text export and conversion work on scans; compress a PDF to a target size for e-mail; PDF password protect / remove; page numbers, header/footer and watermark; redaction (black out text for real); document scanner with the camera (edge detection, de-skew) to PDF; QR / barcode stamp; reusable full-page templates (a letter or invoice with fields); multi-signer "sign here" flags; recent files list with thumbnails; open from Drive/Files/WhatsApp via the system share target (already open-with, add "Share to pdfOS" and a folder view).
**Technical**: move heavy work (conversion, print rendering, search indexing) to a worker with a progress/cancel button; incremental pdf.js text index cached per file; native PDF renderer (`PdfRenderer`) on Android for faster huge files; per-page lazy thumbnails cache; reproducible vendoring script that re-verifies hashes in CI; e2e on real devices (Firebase Test Lab) for installer, print and share; crash-free self-diagnostics screen (no data leaves the phone).
**Security**: a "protected mode" that opens every file as a safe copy by default; show a warning for PDFs with embedded files / launch actions / JavaScript and let the person strip them; PDF signature (PAdES) verification and signing with a device key stored in Android Keystore; encrypted local template store with biometric unlock; automatic wipe of temp files; reproducible, signed builds and SBOM in each release.
**Look and feel**: your own icon/illustrations from the ChatGPT prompt (still placeholder); animations for sign/save; large-text and high-contrast modes; tablet/landscape two-pane layout; dark pages for night reading; haptics; a first-run 3-step tour; home widget "open last file".
**Ease of use**: voice dictation into text boxes; one-tap "fill from my details" for a whole form; "sign and send" wizard; smart file names (date + title); undo history across sessions; drag a page between files; share targets for text/images straight into the writer; Markdown shortcuts (checklists, footnotes), a template gallery for letters/CVs/invoices.

