package com.ownware.ownpdf

import android.content.res.AssetManager
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException

/** Connector. Answers every request of the page from the files of the app. All other addresses are refused. */
class AppServer(private val files: AssetManager) {
    fun answer(address: String): WebResourceResponse {
        val file = appFile(address) ?: return refuse(403, "Blocked")
        return try {
            WebResourceResponse(file.type, null, 200, "OK", mapOf("Cache-Control" to "no-store"), files.open(file.path))
        } catch (_: IOException) {
            refuse(404, "Missing")
        }
    }

    private fun refuse(code: Int, reason: String) = WebResourceResponse("text/plain", "utf-8", code, reason, emptyMap(), ByteArrayInputStream(ByteArray(0)))
}
