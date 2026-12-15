# Security and privacy model (pdfOS)

**Principle:** your files are processed on your device. There is no server, no account and no analytics.

## What we protect against
| Threat | What we do |
|---|---|
| A PDF with active content (JavaScript, launch actions, attachments) | pdf.js runs with scripting off; a banner explains what was found (`pdf/risk.js`, best effort: names inside compressed streams are not seen) and offers a safe copy made of page pictures; "Protected mode" does it automatically. |
| Damaged or hostile files (PDF, Word, Excel, PowerPoint, zip, XML, images) | Size caps, bounded unzip, non-expanding XML parser, header size check before decoding a picture, 40-page / 150 MB scan cap; seeded fuzz tests must finish < 2.5 s. |
| Script injection | Strict CSP (`default-src 'none'`, `script-src 'self'`, no inline script or style); UI built with `h()` text nodes only; static check bans `innerHTML` and friends. |
| Data leaving the device | The only allowed network origin is `api.github.com` (update check). Camera, speech and OCR run locally. Voice typing uses the platform recogniser (a note says audio may be processed by the browser/OS vendor). |
| Hidden personal details in a file you send | "Remove personal details" makes a copy without author, title, software and dates (also the XMP block). Scanned pictures are re-encoded, so camera EXIF (location, device) is not carried over. |
| Someone else using your phone | Optional phone lock (system biometric / screen lock) before using saved details; recent files can be turned off and deleted. |
| Tampered updates | The Android updater verifies the APK checksum and the signing certificate before installing. |
| Bridge abuse (Android) | The native bridge only accepts whitelisted values (paper names, vibration kinds, speech languages), size-checked files and its own origin; the camera permission is granted to our origin, video only. |

## What is stored on the device
Preferences (`pdfos.*` in localStorage), saved templates (size-capped, sanitised on read), an optional seal key (IndexedDB `pdfos-seal`) and up to 5 recent files (IndexedDB `pdfos-recent`, <= 60 MB, on by default, can be switched off). **Settings -> Privacy and data** shows the counts and has "Delete all pdfOS data".

## Seals
A seal (`<name>-seal.json`) = SHA-256 of the file + an ECDSA P-256 signature from a key created on this device. It proves the file is unchanged and was sealed on this device. It does not prove who the person is.

## Known limits
No encryption of saved files, no PAdES signatures, no password protection (no vetted library vendored). Hidden-content detection is best effort. The Android WebView and camera permission flow can only be verified on a real phone.

## Reporting a problem
Use the contact link in About (GitHub issues).
