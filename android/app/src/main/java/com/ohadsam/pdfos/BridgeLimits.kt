package com.ohadsam.pdfos

/** Pure validation for everything the web page may ask the shell to do (JVM-testable, no Android types). */
object BridgeLimits {
    const val MAX_FILE_BYTES = 24 * 1024 * 1024 // keep in step with native.js CAP
    const val MAX_B64_CHARS = MAX_FILE_BYTES / 3 * 4 + 8
    const val MAX_INCOMING_BYTES = 120L * 1024 * 1024 // total for everything one share carries
    const val MAX_INCOMING_FILES = 20
    val TARGETS = setOf("whatsapp", "email", "sms", "any")
    private val MIMES = mapOf(
        "application/pdf" to "pdf",
        "image/png" to "png",
        "image/jpeg" to "jpg",
        "text/plain" to "txt",
        "text/html" to "html",
        "application/json" to "json",
        "text/markdown" to "md",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation" to "pptx",
        "application/zip" to "zip",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" to "docx",
    )

    fun mimeAllowed(mime: String) = mime in MIMES

    /** A safe file name: letters (Hebrew included), digits and ._- () only, never empty, never a path, with the extension that matches the type. */
    fun safeName(name: String, mime: String): String {
        val ext = MIMES[mime] ?: "bin"
        val stem = name.substringBeforeLast('.', name).map { if (it.isLetterOrDigit() || it in "._-() ") it else '_' }.joinToString("")
            .trim().trim('.').take(80).ifEmpty { "file" }
        return "$stem.$ext"
    }

    val HAPTICS = setOf("tap", "ok", "warn")
    fun hapticOk(k: String) = k in HAPTICS

    val SPEECH_LANGS = setOf("he-IL", "en-US")
    fun langOk(l: String) = l in SPEECH_LANGS

    val PAPERS = setOf("a4", "a5", "letter", "legal")
    fun paperOk(p: String) = p in PAPERS
    fun looksPdf(b: ByteArray) = b.size > 8 && b[0] == 0x25.toByte() && b[1] == 0x50.toByte() && b[2] == 0x44.toByte() && b[3] == 0x46.toByte()

    fun targetOk(t: String) = t in TARGETS
    fun base64Ok(s: String) = s.isNotEmpty() && s.length <= MAX_B64_CHARS

    /** Only https links may be handed to the system browser (WhatsApp/mail links are plain <a> links handled by the WebView client). */
    fun externalOk(url: String) = url.startsWith("https://") && url.length < 2048 && url.none { it.isWhitespace() || it.code < 32 }
}
