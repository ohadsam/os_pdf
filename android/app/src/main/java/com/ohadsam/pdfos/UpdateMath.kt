package com.ohadsam.pdfos

import java.security.MessageDigest

/** Pure update rules (JVM-testable): the only URLs we download from, checksum parsing/compare, and the mapping of installer statuses to reasons. */
object UpdateMath {
    const val REPO = "ohadsam/os_pdf"
    const val APK_NAME = "pdfos.apk"
    const val APK_URL = "https://github.com/$REPO/releases/latest/download/$APK_NAME"
    const val SHA_URL = "$APK_URL.sha256"
    const val MAX_APK_BYTES = 200L * 1024 * 1024

    /** Redirects may only land on GitHub's own hosts, over https. */
    fun redirectOk(url: String): Boolean {
        if (!url.startsWith("https://")) return false
        val host = url.removePrefix("https://").substringBefore('/').substringBefore(':').lowercase()
        return host == "github.com" || host.endsWith(".githubusercontent.com") || host == "objects.githubusercontent.com" || host.endsWith(".github.com")
    }

    fun startUrlOk(url: String) = url == APK_URL || url == SHA_URL

    /** First 64-hex token of a `sha256sum` line, lower-cased, or null. */
    fun parseSha(text: String): String? =
        Regex("\\b[0-9a-fA-F]{64}\\b").find(text)?.value?.lowercase()

    fun sha256Hex(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    fun isNewer(candidate: Long, installed: Long) = candidate > installed

    /** Keys the web UI knows (upd.err.*). */
    fun reasonFor(installerStatus: Int): String = when (installerStatus) {
        7 -> "package"      // STATUS_FAILURE_CONFLICT
        4 -> "package"      // STATUS_FAILURE_INVALID
        5 -> "signature"    // STATUS_FAILURE_INCOMPATIBLE
        2 -> "permission"   // STATUS_FAILURE_BLOCKED
        else -> "other"
    }
}
