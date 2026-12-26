package com.ownware.ownpdf

import android.content.res.AssetManager
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException

/** Connector. Answers every request of the page from the files of the app, or with a file that another app gave. All other addresses are refused. */
class AppServer(private val files: AssetManager, private val incoming: Incoming) {
    fun answer(address: String): WebResourceResponse {
        arrivedId(address)?.let { id ->
            val data = incoming.open(id) ?: return refuse(404, "Missing")
            return WebResourceResponse("application/octet-stream", null, 200, "OK", mapOf("Cache-Control" to "no-store"), data)
        }
        val file = appFile(address) ?: return refuse(403, "Blocked")
        return try {
            WebResourceResponse(file.type, null, 200, "OK", mapOf("Cache-Control" to "no-store"), files.open(file.path))
        } catch (_: IOException) {
            refuse(404, "Missing")
        }
    }

    private fun refuse(code: Int, reason: String) = WebResourceResponse("text/plain", "utf-8", code, reason, emptyMap(), ByteArrayInputStream(ByteArray(0)))
}
