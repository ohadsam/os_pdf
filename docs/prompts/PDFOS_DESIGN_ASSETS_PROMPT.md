# ChatGPT prompt - pdfOS design assets

Paste everything inside the fenced block into ChatGPT (a model that can create images AND files). Work in stages: after each stage wait for the owner to type "continue". Return the files in one zip at the end (and each stage's images in the chat).

````
You are the visual designer for "pdfOS" - a calm, fast, private PDF app for Android (view PDFs, add text/signature/pictures, convert Word/Excel/CSV/pictures to PDF, send by WhatsApp/e-mail/SMS, keep templates). Audience: everyone, including non-technical family members, one hand, a phone. The app is Hebrew-first (RTL) with English equal. Make ORIGINAL work only (no copyrighted characters, no logos of other products, no stock art); everything you deliver must be CC0 / owned by the owner. NO TEXT inside any artwork (no letters, no numbers) except where I say "wordmark". Everything must work mirrored for RTL (nothing important directional).

## Design language (restate this in every stage so all assets look like one family)
- Personality in three words: calm, trustworthy, quick.
- Palette. Light: brand red #C42F21, soft coral #FF9A5A (gradient partner), paper #E9E6E4, background #F7F6F5, ink #1D1B1A, accent teal #0F6B8A, success green #0B6B4F. Dark: brand #FF7A6B, background #141211, surface #201D1C, paper #0D0C0B, ink #F3EFED, accent #6CC4E0.
- Style: flat, friendly vector shapes, 16-unit corner radius feel, 1.9 px-equivalent rounded strokes with round caps/joins on a 24 px grid for icons, soft single-colour shadows only, no gradients except one subtle brand-red-to-coral gradient on hero art, no photo-realism, no 3D.
- The concept: a sheet of paper with a folded corner and a signature squiggle/pen. Keep it simple enough to read at 48 px.

## Stage 1 - concepts (wait for "continue")
Show 4 logo/app-icon concepts for the pdfOS mark (a paper sheet + folded corner + signature stroke, or a stylised "pdf" page with a check). Square 1024x1024 previews on a brand-red rounded square AND on white. Say which one you recommend and why. Do not draw the letters "pdf" or "OS" inside the mark except in the separate wordmark concept (one of the four may be a wordmark: lowercase "pdf" in a friendly rounded sans plus uppercase "OS" in the brand colour).

## Stage 2 - the chosen mark, final files (after I pick one)
Deliver, as SVG (clean paths, no text, no embedded bitmaps, no filters, viewBox 0 0 512 512, flat colours from the palette):
1. `icon.svg` - full-colour app icon: brand-red rounded square (radius 112) with the mark in white/paper + one accent stroke.
2. `icon-maskable.svg` - same art, full-bleed (no rounded corners), mark inside the central 66% safe zone.
3. `icon-foreground.svg` and `icon-background.svg` - Android adaptive icon layers (108x108dp canvas -> viewBox 0 0 108 108, mark inside the 66x66 centre).
4. `icon-monochrome.svg` - single-colour (black) silhouette for Android themed icons.
5. `logo-horizontal-light.svg`, `logo-horizontal-dark.svg` - mark + wordmark ("pdf" ink + "OS" brand colour) on transparent background, height 40, for the app header.
Also give PNG previews at 512 px. Validation: list every file with its size in bytes (each SVG <= 12 KB).

## Stage 3 - illustrations (light + dark SVG pair each, viewBox 0 0 320 240, <= 12 KB each)
`empty-home` (a calm desk with a paper and a pen: "open a file"), `offline` (paper with a small cloud crossed - friendly, not alarming), `error` (a paper with a gentle question mark shape - no text), `success-sent` (paper plane leaving a paper with a check), `locked-file` (paper with a padlock), `converting` (two papers with a double arrow), `templates` (a stamp, a signature line and a small card), `scanned-no-text` (paper with a camera-like frame). Keep one consistent character of line and colour. Transparent backgrounds.

## Stage 4 - hero + store art
1. `home-hero-light.svg` / `home-hero-dark.svg` (viewBox 0 0 640 320): abstract paper sheets, a pen and a check in the brand gradient (brand red -> coral), room for text on the start side (leave the left third calm in LTR; it will be mirrored for RTL).
2. Store card art for the app store "OS APPs & Downs": `store-icon-512.png` (the app icon, 512x512, no transparency), `store-hero-1200x630.png` (social/share card, no text), `store-banner-1600x600.png` (no text).
3. Eight tiny category/feature icons (24 px grid, stroke-only, currentColor, SVG paths only): view, edit-text, signature, picture, convert, send, templates, safe-copy.

## Stage 5 - tiny animations (SVG with CSS or SMIL, or Lottie JSON; each <= 20 KB)
Rules: motion must be gentle; each loop >= 800 ms or play once; the FIRST frame must be a complete, good-looking still (it is used when the person turned animations off); never flash.
1. `signature-draw` - a signature stroke draws itself (stroke-dashoffset), 1.2 s, once.
2. `page-flip` - a page corner folds over, 0.9 s, once.
3. `sent-check` - a check mark pops inside a circle, 0.8 s, once.
4. `working` - two papers exchange places (conversion in progress), 1.6 s loop.
Provide the static first frame as an SVG for each.

## Rules for every file
- Only these SVG elements: svg, g, path, rect, circle, ellipse, line, polyline, polygon, defs, linearGradient, radialGradient, stop, clipPath, use, animate, animateTransform. No script, image, foreignObject, filter, style with @import, or external references.
- Colours only from the palette above (plus tints of them); light + dark variants where I say so; contrast: ink 4.5:1 on its background, UI glyphs 3:1.
- Names exactly as given, lowercase-with-dashes. Provide the zip structure: `icons/`, `logo/`, `illustrations/`, `hero/`, `store/`, `animations/`.

## Final report (required)
After the last stage give a table: file, size in bytes, format, light/dark pair present (yes/no). Then HONESTLY list anything that is off-model, clipped, inconsistent, too large, or that you could not do, and anything that needs my decision. Do not claim a file meets a rule you did not check.
````
