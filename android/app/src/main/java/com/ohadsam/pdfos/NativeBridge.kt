package com.ohadsam.pdfos

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Telephony
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import java.io.File

/** The only door from the page to Android. Every argument is validated by [BridgeLimits]; the page can only send/save files it built itself and open https links. */
class NativeBridge(private val activity: MainActivity) {

    @JavascriptInterface
    fun version(): String = try { activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: "0.0.0" } catch (_: Exception) { "0.0.0" }

    /** Writes the file to the app cache and opens WhatsApp / the e-mail app / the SMS app / the system chooser with it attached. */
    @JavascriptInterface
    fun shareFile(name: String, mime: String, base64: String, target: String, subject: String, text: String): Boolean {
        if (!BridgeLimits.mimeAllowed(mime) || !BridgeLimits.targetOk(target) || !BridgeLimits.base64Ok(base64)) return false
        val bytes = try { Base64.decode(base64, Base64.DEFAULT) } catch (_: IllegalArgumentException) { return false }
        if (bytes.size > BridgeLimits.MAX_FILE_BYTES) return false
        val dir = File(activity.cacheDir, "shared").apply { deleteRecursively(); mkdirs() }
        val file = File(dir, BridgeLimits.safeName(name, mime)).apply { writeBytes(bytes) }
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.files", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = mime
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, subject.take(200))
            putExtra(Intent.EXTRA_TEXT, text.take(1000))
            clipData = ClipData.newRawUri(file.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        when (target) {
            "whatsapp" -> intent.setPackage(listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { installed(it) } ?: return launchChooser(intent))
            "sms" -> Telephony.Sms.getDefaultSmsPackage(activity)?.let { intent.setPackage(it) } ?: return launchChooser(intent)
            "email" -> intent.selector = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"))
        }
        return launch(intent) || (target != "any" && launchChooser(Intent(intent).apply { setPackage(null); selector = null }))
    }

    /** Saves into Downloads/pdfOS (MediaStore: no storage permission needed on Android 10+). */
    @JavascriptInterface
    fun saveFile(name: String, mime: String, base64: String): Boolean {
        if (!BridgeLimits.mimeAllowed(mime) || !BridgeLimits.base64Ok(base64)) return false
        val bytes = try { Base64.decode(base64, Base64.DEFAULT) } catch (_: IllegalArgumentException) { return false }
        if (bytes.size > BridgeLimits.MAX_FILE_BYTES) return false
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, BridgeLimits.safeName(name, mime))
            put(MediaStore.Downloads.MIME_TYPE, mime)
            put(MediaStore.Downloads.RELATIVE_PATH, "Download/pdfOS")
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val resolver = activity.contentResolver
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
        return try {
            resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return false
            resolver.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
            true
        } catch (_: Exception) { resolver.delete(uri, null, null); false }
    }

    /** Opens Android's print dialog (printer choice, copies, duplex) for a print-ready PDF built by the page. */
    @JavascriptInterface
    fun printPdf(name: String, base64: String, paper: String, landscape: Boolean): Boolean {
        if (!BridgeLimits.base64Ok(base64) || !BridgeLimits.paperOk(paper)) return false
        val bytes = try { Base64.decode(base64, Base64.DEFAULT) } catch (_: IllegalArgumentException) { return false }
        if (bytes.size > BridgeLimits.MAX_FILE_BYTES || !BridgeLimits.looksPdf(bytes)) return false
        val label = BridgeLimits.safeName(name, "application/pdf")
        activity.runOnUiThread {
            try {
                val size = when (paper) { "a5" -> PrintAttributes.MediaSize.ISO_A5; "letter" -> PrintAttributes.MediaSize.NA_LETTER; "legal" -> PrintAttributes.MediaSize.NA_LEGAL; else -> PrintAttributes.MediaSize.ISO_A4 }
                val attrs = PrintAttributes.Builder().setMediaSize(if (landscape) size.asLandscape() else size.asPortrait()).setMinMargins(PrintAttributes.Margins.NO_MARGINS).build()
                (activity.getSystemService(Context.PRINT_SERVICE) as PrintManager).print(label, PdfPrintAdapter(label, bytes), attrs)
            } catch (_: Exception) { /* no print service */ }
        }
        return true
    }

    /** A file the system handed over ("Open with" / "Share to"), as JSON {name,mime,size,url}; served from the app's own origin. null when none. */
    @JavascriptInterface
    fun takeIncoming(): String? = activity.takeIncomingJson()

    /** A short vibration for confirmations ("tap" | "ok" | "warn"); needs only the normal VIBRATE permission. */
    @JavascriptInterface
    fun haptic(kind: String): Boolean {
        if (!BridgeLimits.hapticOk(kind)) return false
        val effect = when (kind) {
            "ok" -> VibrationEffect.createWaveform(longArrayOf(0, 16, 50, 16), -1)
            "warn" -> VibrationEffect.createWaveform(longArrayOf(0, 40, 70, 40), -1)
            else -> VibrationEffect.createOneShot(14, VibrationEffect.DEFAULT_AMPLITUDE)
        }
        val vibrator = activity.getSystemService(Vibrator::class.java) ?: return false
        return try { vibrator.vibrate(effect); true } catch (_: Exception) { false }
    }

    /** Asks for the phone's fingerprint / face / screen lock; the answer comes back to the page as a 'pdfos-auth' event with the same id. */
    @JavascriptInterface
    fun authenticate(reason: String, id: Int): Boolean { activity.runOnUiThread { activity.authenticate(reason.take(80), id) }; return true }

    /** Speech to text through Android's speech service ('he-IL' or 'en-US'); the text comes back as a 'pdfos-speech' event with the same id. */
    @JavascriptInterface
    fun dictate(lang: String, id: Int): Boolean { if (!BridgeLimits.langOk(lang)) return false; activity.runOnUiThread { activity.dictate(lang, id) }; return true }

    @JavascriptInterface fun startUpdate() { activity.updater.start() }
    @JavascriptInterface fun cancelUpdate() { activity.updater.cancel() }

    @JavascriptInterface
    fun openExternal(url: String): Boolean {
        if (!BridgeLimits.externalOk(url)) return false
        return launch(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }

    private fun installed(pkg: String) = try { activity.packageManager.getPackageInfo(pkg, 0); true } catch (_: PackageManager.NameNotFoundException) { false }

    private fun launch(i: Intent): Boolean {
        activity.runOnUiThread { try { activity.startActivity(i) } catch (_: Exception) { /* no app */ } }
        return i.resolveActivity(activity.packageManager) != null || i.`package` != null
    }

    private fun launchChooser(i: Intent): Boolean {
        val c = Intent.createChooser(i.apply { setPackage(null) }, activity.getString(R.string.chooser_title)).apply { addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION) }
        activity.runOnUiThread { try { activity.startActivity(c) } catch (_: Exception) { /* no app */ } }
        return true
    }
}
