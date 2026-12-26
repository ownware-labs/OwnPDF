package com.ownware.ownpdf

import android.util.Base64
import android.webkit.JavascriptInterface

/**
 * Connector. The functions that the page can call, see src/engines/device.ts. Only the app itself is ever loaded, so no other page can reach them.
 * The page calls from its own thread.
 */
class PageDoor(private val downloads: Downloads, private val onLook: (Boolean) -> Unit) {
    @JavascriptInterface fun begin(name: String): String = downloads.begin(name).orEmpty()
    @JavascriptInterface fun write(id: String, piece: String): Boolean = downloads.write(id, Base64.decode(piece, Base64.DEFAULT))
    @JavascriptInterface fun finish(id: String): String = downloads.finish(id).orEmpty()
    @JavascriptInterface fun drop(id: String) = downloads.drop(id)
    @JavascriptInterface fun look(dark: Boolean) = onLook(dark)
}
