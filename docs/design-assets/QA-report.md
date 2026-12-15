# pdfOS — delivery and QA

Design language for all stages: calm, trustworthy, quick; rounded flat vector, palette-only (black exception for monochrome and currentColor for feature icons), no external assets, no embedded fonts or bitmaps in SVG. Selected concept 1: folded paper and signature, selected autonomously as requested. All original vector geometry, intended for owner use under CC0 to the extent rights can be waived.

Stage 1: four concepts, on red and light background, 1024 square PNGs. The light background is palette off-white rather than pure white.
Stage 2: app icon, maskable, adaptive layers, monochrome, and custom path wordmarks. Header SVG height 40; header PNG width 512 with proportional height. Store icon uses full-bleed red to remain opaque.
Stage 3: eight matched light/dark illustration pairs.
Stage 4: two hero variants, three opaque store PNGs and eight currentColor icons.
Stage 5: four SMIL files and four static companions. Signature starts complete, quickly retracts then draws to reconcile the complete-first-frame requirement with drawing motion.

QA: all SVG XML parsed, allowed element list verified, all SVGs rasterized using CairoSVG, size limits checked, PNGs decoded, store PNGs checked opaque. Static contact sheet visually reviewed before final refinements. SMIL playback not tested in browser or Android; Android VectorDrawable does not directly support arbitrary SVG/SMIL. RTL mirroring is for illustrations/layout, not the wordmark or signature identity. Actual Android launcher masks and device rendering not tested. Contrast not exhaustively measured for every pair, especially decorative gradient and fold. No pure white used except where explicitly required black monochrome; light paper is palette off-white. No external reference files or fonts used.

## Asset inventory

| File | Bytes | Format | Light/dark pair |
|---|---:|---|---|
| animations/page-flip-static.svg | 346 | SVG | no |
| animations/page-flip.svg | 461 | SVG | no |
| animations/sent-check-static.svg | 296 | SVG | no |
| animations/sent-check.svg | 431 | SVG | no |
| animations/signature-draw-static.svg | 477 | SVG | no |
| animations/signature-draw.svg | 631 | SVG | no |
| animations/working-static.svg | 413 | SVG | no |
| animations/working.svg | 679 | SVG | no |
| concepts/concept-1-red.png | 32233 | PNG | no |
| concepts/concept-1-red.svg | 549 | SVG | no |
| concepts/concept-1-white.png | 31931 | PNG | no |
| concepts/concept-1-white.svg | 549 | SVG | no |
| concepts/concept-2-red.png | 28245 | PNG | no |
| concepts/concept-2-red.svg | 493 | SVG | no |
| concepts/concept-2-white.png | 27999 | PNG | no |
| concepts/concept-2-white.svg | 493 | SVG | no |
| concepts/concept-3-red.png | 29949 | PNG | no |
| concepts/concept-3-red.svg | 499 | SVG | no |
| concepts/concept-3-white.png | 29649 | PNG | no |
| concepts/concept-3-white.svg | 499 | SVG | no |
| concepts/concept-4-red.png | 24744 | PNG | no |
| concepts/concept-4-red.svg | 509 | SVG | no |
| concepts/concept-4-white.png | 24429 | PNG | no |
| concepts/concept-4-white.svg | 509 | SVG | no |
| hero/home-hero-dark.svg | 1499 | SVG | yes |
| hero/home-hero-light.svg | 1499 | SVG | yes |
| icons/convert.svg | 294 | SVG | no |
| icons/edit-text.svg | 288 | SVG | no |
| icons/icon-background.png | 1899 | PNG | no |
| icons/icon-background.svg | 159 | SVG | no |
| icons/icon-foreground.png | 8235 | PNG | no |
| icons/icon-foreground.svg | 481 | SVG | no |
| icons/icon-maskable.png | 8482 | PNG | no |
| icons/icon-maskable.svg | 548 | SVG | no |
| icons/icon-monochrome.png | 6002 | PNG | no |
| icons/icon-monochrome.svg | 416 | SVG | no |
| icons/icon.png | 14626 | PNG | no |
| icons/icon.svg | 549 | SVG | no |
| icons/picture.svg | 289 | SVG | no |
| icons/safe-copy.svg | 251 | SVG | no |
| icons/send.svg | 236 | SVG | no |
| icons/signature.svg | 268 | SVG | no |
| icons/templates.svg | 267 | SVG | no |
| icons/view.svg | 272 | SVG | no |
| illustrations/converting-dark.svg | 1107 | SVG | yes |
| illustrations/converting-light.svg | 1107 | SVG | yes |
| illustrations/empty-home-dark.svg | 892 | SVG | yes |
| illustrations/empty-home-light.svg | 892 | SVG | yes |
| illustrations/error-dark.svg | 801 | SVG | yes |
| illustrations/error-light.svg | 801 | SVG | yes |
| illustrations/locked-file-dark.svg | 983 | SVG | yes |
| illustrations/locked-file-light.svg | 983 | SVG | yes |
| illustrations/offline-dark.svg | 905 | SVG | yes |
| illustrations/offline-light.svg | 905 | SVG | yes |
| illustrations/scanned-no-text-dark.svg | 890 | SVG | yes |
| illustrations/scanned-no-text-light.svg | 890 | SVG | yes |
| illustrations/success-sent-dark.svg | 987 | SVG | yes |
| illustrations/success-sent-light.svg | 987 | SVG | yes |
| illustrations/templates-dark.svg | 1129 | SVG | yes |
| illustrations/templates-light.svg | 1129 | SVG | yes |
| logo/logo-horizontal-dark.png | 13513 | PNG | yes |
| logo/logo-horizontal-dark.svg | 933 | SVG | yes |
| logo/logo-horizontal-light.png | 14239 | PNG | yes |
| logo/logo-horizontal-light.svg | 933 | SVG | yes |
| store/store-banner-1600x600.png | 24933 | PNG | no |
| store/store-hero-1200x630.png | 24632 | PNG | no |
| store/store-icon-512.png | 8880 | PNG | no |