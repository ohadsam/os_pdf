# Android WebView shell (reference: pdfOS `android/`; templates in `templates/android/`)

Thin Kotlin app that packages the unchanged `web/` folder as assets. Package `com.ohadsam.<app>`, minSdk 29, target/compile 34, AGP 8.5.x, Kotlin 1.9.x, Gradle via `gradle/actions/setup-gradle` in CI (no wrapper needed). Kotlin cannot be compiled in the sandbox: **CI is the compiler** - push the branch early and read the job log.

## 1. Gradle
`versionName`/`versionCode` read from `../../web/version.json` (one source); `sourceSets.main.assets.srcDirs("../../web")`; lint `abortOnError = true`; one committed shared keystore `<app>.keystore` (documented exception to "no secrets", gives stable in-place updates; optional private `KEYSTORE_*` secrets override in CI). `./gradlew testDebugUnitTest lintRelease assembleRelease`.

## 2. MainActivity
`WebViewAssetLoader` serving `https://appassets.androidplatform.net/` from assets (so `.js` gets a JS MIME - vendored libs must use `.js` not `.mjs`); `shouldOverrideUrlLoading`: only the asset origin stays in the WebView, everything else goes to the system browser/intent; `allowFileAccess=false`, `allowContentAccess=false`, no mixed content, safe browsing on, `setJavaScriptEnabled(true)` only for our origin; hardware back -> page history, then exit; handles `VIEW`/`SEND` intents (open-with) by copying the content URI into app-private cache with a size cap and handing the page a token through `takeIncoming()`.

## 3. NativeBridge (the only JS door, `@JavascriptInterface`)
Every method validates arguments and caps sizes through `BridgeLimits` (mime allow-list, target allow-list, name sanitising, byte caps) and has JVM tests (`BridgeLimitsTest`). Typical set: `version()`, `shareFile(name, mime, base64, target)` (FileProvider + chooser, targets whatsapp/email/sms/any), `saveFile(...)` (MediaStore Downloads / SAF), `takeIncoming()`, `openExternal(url)` (https only), `startUpdate(url)` / `cancelUpdate()` (see `in-app-update-whatsnew.md`). Web side only through `js/native.js`; every call is feature-detected so the browser path keeps working.

## 4. Permissions
Ask only what the feature needs, each with a written reason in the manifest comment + `ARCHITECTURE.md` + the store catalog `permissions` list. `INTERNET` (update check + shared links) and `REQUEST_INSTALL_PACKAGES` (in-app update) are the defaults. `<queries>` for WhatsApp/WhatsApp Business/Gmail when sharing. Narrow `FileProvider` paths (cache only). Permission UX state model `granted | ask | blocked | unsupported`, one Settings section, start-up sheet only for required ones.

## 5. Background work, widgets (only if the product needs them)
Foreground service with notification channel, exact alarms + boot re-arm, widget providers with snapshot JSON; pure schedule math in Kotlin with JVM tests; battery/Autostart notes per vendor; never claim these work without a phone.

## 6. Verification
CI android job: unit tests, lint, signed release APK + sha256 artifact; `main` only -> release job. What needs a phone and must be said honestly: installer flow, real WhatsApp/SMS targets, open-with from other apps, hardware back, vendor battery rules.
