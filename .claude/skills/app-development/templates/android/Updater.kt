package com.ohadsam.pdfos

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

/**
 * In-app update: downloads the latest signed APK from this app's own GitHub release, verifies (sha256 asset, same package, newer versionCode,
 * same signing certificate) and installs it with PackageInstaller as an UPDATE (data stays). Progress goes to the page as 'pdfos-update' events.
 */
class Updater(private val activity: Activity, private val emit: (String) -> Unit) {
    private val running = AtomicBoolean(false)
    @Volatile private var cancelled = false
    private var receiver: BroadcastReceiver? = null

    fun cancel() { cancelled = true }

    fun start() {
        if (!running.compareAndSet(false, true)) return
        cancelled = false
        Thread { try { run() } catch (e: Exception) { fail("network") } finally { running.set(false) } }.start()
    }

    private fun send(phase: String, pct: Int? = null, reason: String? = null) {
        val json = StringBuilder("{\"phase\":\"").append(phase).append('"')
        if (pct != null) json.append(",\"pct\":").append(pct)
        if (reason != null) json.append(",\"reason\":\"").append(reason).append('"')
        emit(json.append('}').toString())
    }

    private fun fail(reason: String) = send("error", reason = reason)

    private fun run() {
        if (!activity.packageManager.canRequestPackageInstalls()) {
            activity.runOnUiThread {
                activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}")))
            }
            fail("permission"); return
        }
        send("downloading", 0)
        val dir = File(activity.cacheDir, "update").apply { deleteRecursively(); mkdirs() }
        val shaOut = java.io.ByteArrayOutputStream()
        if (!fetch(UpdateMath.SHA_URL, 4096, false) { b, n -> shaOut.write(b, 0, n) }) return fail("network")
        val expected = UpdateMath.parseSha(shaOut.toString("UTF-8")) ?: return fail("verify")
        val apk = File(dir, UpdateMath.APK_NAME)
        val ok = FileOutputStream(apk).use { out -> fetch(UpdateMath.APK_URL, UpdateMath.MAX_APK_BYTES, true) { b, n -> out.write(b, 0, n) } }
        if (cancelled) return
        if (!ok) return fail("network")
        send("verifying")
        val md = MessageDigest.getInstance("SHA-256")
        apk.inputStream().use { s -> val buf = ByteArray(65536); while (true) { val n = s.read(buf); if (n < 0) break; md.update(buf, 0, n) } }
        if (md.digest().joinToString("") { "%02x".format(it) } != expected) { apk.delete(); return fail("verify") }
        val pm = activity.packageManager
        @Suppress("DEPRECATION")
        val info = pm.getPackageArchiveInfo(apk.path, PackageManager.GET_SIGNING_CERTIFICATES) ?: return fail("package")
        if (info.packageName != activity.packageName) return fail("package")
        val installed = pm.getPackageInfo(activity.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
        if (!UpdateMath.isNewer(info.longVersionCode, installed.longVersionCode)) return fail("version")
        val a = info.signingInfo?.apkContentsSigners?.map { UpdateMath.sha256Hex(it.toByteArray()) }?.toSet().orEmpty()
        val b = installed.signingInfo?.apkContentsSigners?.map { UpdateMath.sha256Hex(it.toByteArray()) }?.toSet().orEmpty()
        if (a.isEmpty() || a != b) return fail("signature")
        if (cancelled) return
        install(apk)
    }

    /** Streams [url] to [sink] (redirects only within GitHub, https only, size-capped). Returns false on any problem. */
    private fun fetch(url: String, cap: Long, progress: Boolean, sink: (ByteArray, Int) -> Unit): Boolean {
        var current = url
        for (hop in 0..5) {
            val c = URL(current).openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false; c.connectTimeout = 20000; c.readTimeout = 30000
            try {
                if (c.responseCode in 300..399) {
                    val next = c.getHeaderField("Location") ?: return false
                    val abs = URL(URL(current), next).toString()
                    if (!UpdateMath.redirectOk(abs)) return false
                    current = abs; continue
                }
                if (c.responseCode != 200) return false
                val total = c.contentLengthLong
                if (total > cap) return false
                var done = 0L; var last = -1
                c.inputStream.use { input ->
                    val buf = ByteArray(65536)
                    while (true) {
                        if (cancelled) return false
                        val n = input.read(buf); if (n < 0) break
                        done += n; if (done > cap) return false
                        sink(buf, n)
                        if (progress && total > 0) { val p = (done * 100 / total).toInt(); if (p != last) { last = p; send("downloading", p) } }
                    }
                }
                return done > 0
            } finally { c.disconnect() }
        }
        return false
    }

    private fun install(apk: File) {
        val ctx = activity.applicationContext
        val action = "${ctx.packageName}.UPDATE_RESULT"
        receiver?.let { try { ctx.unregisterReceiver(it) } catch (_: Exception) {} }
        receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                when (val st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1)) {
                    PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                        @Suppress("DEPRECATION")
                        val confirm = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else i.getParcelableExtra(Intent.EXTRA_INTENT)
                        if (confirm != null) { send("confirm"); activity.runOnUiThread { activity.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
                    }
                    PackageInstaller.STATUS_SUCCESS -> { send("done"); try { c.unregisterReceiver(this) } catch (_: Exception) {} }
                    else -> { fail(UpdateMath.reasonFor(st)); try { c.unregisterReceiver(this) } catch (_: Exception) {} }
                }
            }
        }
        ContextCompat.registerReceiver(ctx, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
        send("installing")
        val installer = ctx.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply { setAppPackageName(ctx.packageName) }
        val id = installer.createSession(params)
        installer.openSession(id).use { s ->
            apk.inputStream().use { input -> s.openWrite("pdfos", 0, apk.length()).use { out -> input.copyTo(out); s.fsync(out) } }
            val pi = PendingIntent.getBroadcast(ctx, id, Intent(action).setPackage(ctx.packageName), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
            s.commit(pi.intentSender)
        }
    }
}
