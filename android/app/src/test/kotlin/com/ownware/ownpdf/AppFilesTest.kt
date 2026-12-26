package com.ownware.ownpdf

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AppFilesTest {
    @Test fun `an address of the app leads to its file`() {
        assertEquals(AppFile("index.html", "text/html"), appFile(HOME))
        assertEquals(AppFile("index.html", "text/html"), appFile("$HOME#/merge"))
        assertEquals(AppFile("assets/qpdf.wasm", "application/wasm"), appFile("${HOME}assets/qpdf.wasm?v=1#x"))
        assertEquals(AppFile("vendor/pdfjs/cmaps/UniGB.bcmap", "application/octet-stream"), appFile("${HOME}vendor/pdfjs/cmaps/UniGB.bcmap"))
        assertEquals(AppFile("assets/eng.traineddata-x", "application/octet-stream"), appFile("${HOME}assets/eng.traineddata-x.gz"))
        assertEquals(AppFile("LICENSE", "application/octet-stream"), appFile("${HOME}LICENSE"))
    }

    @Test fun `every other address is refused`() {
        for (address in listOf("https://example.com/", "http://app.ownpdf.invalid/", "https://app.ownpdf.invalid.example.com/", "file:///etc/hosts", "content://x", "${HOME}../x", "${HOME}a//b", "${HOME}a/../b", ""))
            assertNull(address, appFile(address))
    }

    @Test fun `only web links open in the browser`() {
        assertEquals(listOf(true, true, false, false, false), listOf("https://a.example/", "http://a.example/", "intent://x", "javascript:x", "file:///x").map(::isWebLink))
    }

    @Test fun `an old WebView is named, an unknown one is not`() {
        assertEquals(listOf(true, false, false, false, false), listOf("99.0.1", "133.0.6943.137", "159.0.8154.107", null, "unknown").map(::isOldWebView))
    }
}
