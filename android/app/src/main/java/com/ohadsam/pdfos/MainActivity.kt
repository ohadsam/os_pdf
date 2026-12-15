package com.ohadsam.pdfos

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.speech.RecognizerIntent
import org.json.JSONObject
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.util.concurrent.atomic.AtomicInteger

/** Hosts the unchanged web app (assets) in a locked-down WebView on https://appassets.androidplatform.net and wires file picking, "open with" and the native bridge. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    lateinit var updater: Updater
    private var chooser: ValueCallback<Array<Uri>>? = null
    private val ids = AtomicInteger(0)
    private var pendingCamera: PermissionRequest? = null
    private var speechId = 0
    @Volatile private var incoming: List<Incoming> = emptyList()
    @Volatile private var taken = true
    private data class Incoming(val id: Int, val uri: Uri, val name: String, val mime: String, val size: Long, val scan: Boolean)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)
        updater = Updater(this) { json -> runOnUiThread { web.evaluateJavascript("dispatchEvent(new CustomEvent('pdfos-update',{detail:$json}))", null) } }
        val loader = WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/_incoming/", WebViewAssetLoader.PathHandler { path -> serveIncoming(path) })
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true
            allowFileAccess = false; allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false); setGeolocationEnabled(false)
            cacheMode = WebSettings.LOAD_DEFAULT
        }
        web.addJavascriptInterface(NativeBridge(this), "NativeBridge")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? = loader.shouldInterceptRequest(request.url)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.scheme == "https" && u.host == HOST) return false
                // everything else leaves the app: https links, WhatsApp, mail, sms, tel
                if (u.scheme in setOf("https", "mailto", "sms", "smsto", "tel")) try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) { /* no app */ }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            /** The scanner asks for the camera (video only, never the microphone) and only our own page may get it. */
            override fun onPermissionRequest(request: PermissionRequest) {
                val video = request.resources.filter { it == PermissionRequest.RESOURCE_VIDEO_CAPTURE }.toTypedArray()
                if (video.isEmpty() || request.origin.host != HOST) { request.deny(); return }
                runOnUiThread {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) request.grant(video)
                    else { pendingCamera?.deny(); pendingCamera = request; requestPermissions(arrayOf(Manifest.permission.CAMERA), REQ_CAMERA) }
                }
            }
            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                chooser?.onReceiveValue(null); chooser = cb
                return try {
                    startActivityForResult(params.createIntent(), REQ_FILE); true
                } catch (_: Exception) { chooser = null; false }
            }
        }
        if (savedInstanceState == null) web.loadUrl("https://$HOST/index.html" + (routeOf(intent)?.let { "#$it" } ?: "")) else web.restoreState(savedInstanceState)
        handle(intent)
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); web.saveState(outState) }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent); setIntent(intent)
        routeOf(intent)?.let { web.evaluateJavascript("location.hash='$it'", null) }
        if (handle(intent)) web.evaluateJavascript("dispatchEvent(new Event('pdfos-incoming'))", null)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_FILE) {
            chooser?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data)); chooser = null
        } else if (requestCode == REQ_SPEECH) {
            val said = if (resultCode == RESULT_OK) data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty() else ""
            web.evaluateJavascript("dispatchEvent(new CustomEvent('pdfos-speech',{detail:{id:$speechId,text:${JSONObject.quote(said.take(2000))}}}))", null)
        } else @Suppress("DEPRECATION") super.onActivityResult(requestCode, resultCode, data)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode != REQ_CAMERA) { super.onRequestPermissionsResult(requestCode, permissions, grantResults); return }
        val request = pendingCamera ?: return; pendingCamera = null
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) else request.deny()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (web.canGoBack()) web.goBack() else @Suppress("DEPRECATION") super.onBackPressed() }

    /** Voice typing through the system speech service (it may use the internet; the app itself sends nothing). */
    fun dictate(lang: String, id: Int) {
        speechId = id
        val ask = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
        try { startActivityForResult(ask, REQ_SPEECH) } catch (_: Exception) { web.evaluateJavascript("dispatchEvent(new CustomEvent('pdfos-speech',{detail:{id:$id,text:\"\"}}))", null) }
    }

    /** Fingerprint / face / screen-lock check. Reports ok=true when approved, and also when the phone has no lock at all (nothing to ask). */
    fun authenticate(reason: String, id: Int) {
        val reply = { ok: Boolean -> runOnUiThread { web.evaluateJavascript("dispatchEvent(new CustomEvent('pdfos-auth',{detail:{id:$id,ok:$ok}}))", null) } }
        try {
            val builder = BiometricPrompt.Builder(this).setTitle(getString(R.string.app_name)).setSubtitle(reason)
            if (Build.VERSION.SDK_INT >= 30) builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL) else allowDeviceCredentialLegacy(builder)
            builder.build().authenticate(CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { reply(true) }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) { reply(errorCode in NO_LOCK_ERRORS) }
            })
        } catch (_: Exception) { reply(true) }
    }

    @Suppress("DEPRECATION")
    private fun allowDeviceCredentialLegacy(b: BiometricPrompt.Builder) { b.setDeviceCredentialAllowed(true) }

    /** Remembers the file(s) an "open with" / "share to" intent carries (several pictures or PDFs for "share to"). Returns true when there is at least one. */
    private fun handle(i: Intent?): Boolean {
        i ?: return false
        val uris: List<Uri> = when (i.action) {
            Intent.ACTION_VIEW -> listOfNotNull(i.data)
            Intent.ACTION_SEND -> @Suppress("DEPRECATION") listOfNotNull(i.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
            Intent.ACTION_SEND_MULTIPLE -> @Suppress("DEPRECATION") (i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM) ?: arrayListOf<Uri>()).toList()
            else -> emptyList()
        }
        val scan = i.component?.className?.endsWith("ScanAlias") == true // chosen from the "Scan with pdfOS" entry
        var total = 0L
        val list = ArrayList<Incoming>()
        for (uri in uris.take(BridgeLimits.MAX_INCOMING_FILES)) {
            if (uri.scheme != "content") continue // file:// is not served: only content URIs the sender granted us
            var name = "file"; var size = -1L
            try { contentResolver.query(uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) { c.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { name = c.getString(it) ?: name }; c.getColumnIndex(OpenableColumns.SIZE).takeIf { it >= 0 }?.let { size = c.getLong(it) } } } } catch (_: Exception) { continue }
            if (size > BridgeLimits.MAX_INCOMING_BYTES || total + maxOf(size, 0L) > BridgeLimits.MAX_INCOMING_BYTES) continue
            total += maxOf(size, 0L)
            list.add(Incoming(ids.incrementAndGet(), uri, name, contentResolver.getType(uri) ?: i.type ?: "application/octet-stream", size, scan))
        }
        if (list.isEmpty()) return false
        incoming = list; taken = false
        return true
    }

    /** JSON array for the page (once), or null. Built by hand: only the display name needs escaping. */
    fun takeIncomingJson(): String? {
        val list = incoming
        if (taken || list.isEmpty()) return null
        taken = true
        return list.joinToString(",", "[", "]") { x ->
            val esc = x.name.take(120).replace("\\", "\\\\").replace("\"", "\\\"").filter { it.code >= 32 }
            "{\"name\":\"$esc\",\"mime\":\"${x.mime.filter { it.isLetterOrDigit() || it in "/.+-" }}\",\"size\":${x.size},\"scan\":${x.scan},\"url\":\"https://$HOST/_incoming/${x.id}\"}"
        }
    }

    private fun serveIncoming(path: String): WebResourceResponse? {
        val x = incoming.firstOrNull { it.id.toString() == path.trimEnd('/') } ?: return null
        return try {
            val stream = contentResolver.openInputStream(x.uri) ?: return null
            WebResourceResponse("application/octet-stream", null, 200, "OK", mapOf("Cache-Control" to "no-store"), stream)
        } catch (_: Exception) { WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0))) }
    }

    companion object {
        const val HOST = "appassets.androidplatform.net"
        private const val REQ_FILE = 17
        private const val REQ_CAMERA = 18
        private const val REQ_SPEECH = 19
        /** BiometricPrompt errors that mean the phone has nothing to check against (no lock screen / no sensor): not a refusal. */
        private val NO_LOCK_ERRORS = setOf(1, 11, 12, 14)
        /** Sent by the launcher shortcut and the home-screen widget: open straight into the scanner. */
        const val ACTION_SCAN = "com.ohadsam.pdfos.SCAN"
        /** Sent by the other home-screen widgets: open pdfOS on one of a few fixed screens (EXTRA_ROUTE); anything else is ignored. */
        const val ACTION_GO = "com.ohadsam.pdfos.GO"
        const val EXTRA_ROUTE = "route"
        private val ROUTES = setOf("/", "/scan", "/write", "/convert", "/templates")
        fun routeOf(i: Intent?): String? = when (i?.action) {
            ACTION_SCAN -> "/scan"
            ACTION_GO -> i.getStringExtra(EXTRA_ROUTE)?.takeIf { it in ROUTES }
            else -> null
        }
    }
}
