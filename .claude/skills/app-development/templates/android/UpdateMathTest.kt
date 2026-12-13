package com.ohadsam.pdfos

import org.junit.Assert.*
import org.junit.Test

class UpdateMathTest {
    @Test fun onlyOurReleaseUrlsStartADownload() {
        assertTrue(UpdateMath.startUrlOk(UpdateMath.APK_URL)); assertTrue(UpdateMath.startUrlOk(UpdateMath.SHA_URL))
        assertFalse(UpdateMath.startUrlOk("https://evil.example/pdfos.apk")); assertTrue(UpdateMath.APK_URL.endsWith("/releases/latest/download/pdfos.apk"))
    }
    @Test fun redirectsStayOnGithubOverHttps() {
        assertTrue(UpdateMath.redirectOk("https://objects.githubusercontent.com/github-production-release-asset/1")); assertTrue(UpdateMath.redirectOk("https://github.com/x"))
        assertFalse(UpdateMath.redirectOk("http://github.com/x")); assertFalse(UpdateMath.redirectOk("https://github.com.evil.com/x")); assertFalse(UpdateMath.redirectOk("https://evilgithubusercontent.com/x")); assertFalse(UpdateMath.redirectOk("https://evil.com/github.com"))
    }
    @Test fun shaParsing() {
        val h = "a".repeat(64)
        assertEquals(h, UpdateMath.parseSha("$h  pdfos.apk\n")); assertEquals(h, UpdateMath.parseSha("${h.uppercase()} *pdfos.apk")); assertNull(UpdateMath.parseSha("nothing here")); assertNull(UpdateMath.parseSha("abc123"))
    }
    @Test fun shaOfKnownBytes() { assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", UpdateMath.sha256Hex("abc".toByteArray())) }
    @Test fun versionOrder() { assertTrue(UpdateMath.isNewer(3, 2)); assertFalse(UpdateMath.isNewer(2, 2)); assertFalse(UpdateMath.isNewer(1, 2)) }
    @Test fun statusMapping() { assertEquals("signature", UpdateMath.reasonFor(5)); assertEquals("permission", UpdateMath.reasonFor(2)); assertEquals("other", UpdateMath.reasonFor(1)) }
}
