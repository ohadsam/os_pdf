package com.ohadsam.pdfos

import org.junit.Assert.*
import org.junit.Test

class BridgeLimitsTest {
    @Test fun safeNameKeepsHebrewAndStripsPaths() {
        assertEquals("שלום עולם.pdf", BridgeLimits.safeName("שלום עולם.pdf", "application/pdf"))
        val t = BridgeLimits.safeName("../../etc/passwd", "application/pdf")
        assertFalse(t.contains("/")); assertFalse(t.startsWith(".")); assertTrue(t.endsWith(".pdf"))
        assertFalse(BridgeLimits.safeName("a/b\\c:d*e", "image/png").any { it == '/' || it == '\\' || it == ':' || it == '*' })
        assertEquals("file.pdf", BridgeLimits.safeName("...", "application/pdf"))
        assertTrue(BridgeLimits.safeName("x".repeat(500), "application/pdf").length <= 84)
        assertEquals("a.docx", BridgeLimits.safeName("a.exe", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
    }
    @Test fun mimeAndTargetAllowLists() {
        assertTrue(BridgeLimits.mimeAllowed("application/pdf")); assertFalse(BridgeLimits.mimeAllowed("application/vnd.android.package-archive")); assertTrue(BridgeLimits.mimeAllowed("text/html")); assertTrue(BridgeLimits.mimeAllowed("application/json")); assertFalse(BridgeLimits.mimeAllowed("image/svg+xml"))
        assertTrue(BridgeLimits.targetOk("whatsapp")); assertFalse(BridgeLimits.targetOk("shell"))
    }
    @Test fun sizeCaps() {
        assertFalse(BridgeLimits.base64Ok("")); assertTrue(BridgeLimits.base64Ok("AAAA")); assertFalse(BridgeLimits.base64Ok("A".repeat(BridgeLimits.MAX_B64_CHARS + 1)))
    }
    @Test fun externalLinksAreHttpsOnly() {
        assertTrue(BridgeLimits.externalOk("https://github.com/ohadsam/os_pdf/issues"))
        assertFalse(BridgeLimits.externalOk("http://x.com")); assertFalse(BridgeLimits.externalOk("intent://x#Intent;end")); assertFalse(BridgeLimits.externalOk("javascript:alert(1)")); assertFalse(BridgeLimits.externalOk("https://a.com/ b"))
    }

    @Test
    fun printInputsAreChecked() {
        assertTrue(BridgeLimits.paperOk("a4")); assertTrue(BridgeLimits.paperOk("letter")); assertFalse(BridgeLimits.paperOk("a0")); assertFalse(BridgeLimits.paperOk(""))
        assertTrue(BridgeLimits.looksPdf("%PDF-1.7\n".toByteArray())); assertFalse(BridgeLimits.looksPdf("<html>......".toByteArray())); assertFalse(BridgeLimits.looksPdf(ByteArray(3)))
    }

    @Test
    fun hapticKindsAreFixed() {
        assertTrue(BridgeLimits.hapticOk("tap")); assertTrue(BridgeLimits.hapticOk("warn")); assertFalse(BridgeLimits.hapticOk("")); assertFalse(BridgeLimits.hapticOk("buzz forever"))
    }

    @Test
    fun speechLanguagesAreFixed() {
        assertTrue(BridgeLimits.langOk("he-IL")); assertTrue(BridgeLimits.langOk("en-US")); assertFalse(BridgeLimits.langOk("fr-FR")); assertFalse(BridgeLimits.langOk("he-IL; rm"))
    }
    @Test fun sharingSeveralFilesIsBounded() { assertTrue(BridgeLimits.MAX_INCOMING_FILES in 2..50); assertTrue(BridgeLimits.MAX_INCOMING_BYTES <= 200L * 1024 * 1024) }
}
