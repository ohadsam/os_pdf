// Offline-first service worker. VERSION equals version.json (scripts/bump-version.mjs + a unit test enforce it); SHELL is written by scripts/update-shell.mjs.
const VERSION = '0.2.0';
const CACHE = `pdfos-${VERSION}`;
// SHELL:begin
const SHELL = [
  './',
  'changelog.json',
  'css/app.css',
  'icon-maskable.svg',
  'icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/app.js',
  'js/appVersion.js',
  'js/convert/csv.js',
  'js/convert/doc.js',
  'js/convert/docx.js',
  'js/convert/fromPdf.js',
  'js/convert/html.js',
  'js/convert/markdown.js',
  'js/convert/ole.js',
  'js/convert/ppt.js',
  'js/convert/pptx.js',
  'js/convert/sheet.js',
  'js/convert/toPdf.js',
  'js/convert/xls.js',
  'js/convert/xlsx.js',
  'js/convert/xml.js',
  'js/doc.js',
  'js/i18n.js',
  'js/icons.js',
  'js/native.js',
  'js/pdf/bidi.js',
  'js/pdf/build.js',
  'js/pdf/engine.js',
  'js/pdf/fields.js',
  'js/pdf/layout.js',
  'js/pdf/outline.js',
  'js/pdf/print.js',
  'js/pdf/printplan.js',
  'js/pdf/risk.js',
  'js/pdf/save.js',
  'js/pdf/textlayout.js',
  'js/pdf/vendor.js',
  'js/router.js',
  'js/search.js',
  'js/searchIndex.js',
  'js/share.js',
  'js/store.js',
  'js/templates.js',
  'js/theme-boot.js',
  'js/ui/about.js',
  'js/ui/compose.js',
  'js/ui/convert.js',
  'js/ui/editor.js',
  'js/ui/format.js',
  'js/ui/guide.js',
  'js/ui/home.js',
  'js/ui/imageTools.js',
  'js/ui/mdPreview.js',
  'js/ui/pages.js',
  'js/ui/place.js',
  'js/ui/print.js',
  'js/ui/search.js',
  'js/ui/settings.js',
  'js/ui/shareSheet.js',
  'js/ui/sheet.js',
  'js/ui/sidebar.js',
  'js/ui/signpad.js',
  'js/ui/templates.js',
  'js/ui/tour.js',
  'js/ui/updateUi.js',
  'js/ui/viewer.js',
  'js/ui/whatsnew.js',
  'js/update.js',
  'js/util.js',
  'manifest.webmanifest',
  'vendor/VENDOR.json',
  'vendor/fflate.js',
  'vendor/fontkit.umd.min.js',
  'vendor/fonts/LiberationSans-Bold.ttf',
  'vendor/fonts/LiberationSans-Regular.ttf',
  'vendor/pdf-lib.esm.min.js',
  'vendor/pdfjs/pdf.min.js',
  'vendor/pdfjs/pdf.worker.min.js',
  'version.json',
  'index.html',
];
// SHELL:end

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // never touch cross-origin (the update check talks to GitHub directly)
  // version.json and changelog.json: network first, so a new version shows up right away; the cache is the offline fallback.
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/changelog.json')) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return r; }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return r; })).catch(() => caches.match('index.html')));
});
