package com.ownware.ownpdf

import android.content.ContentResolver
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import java.io.InputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONArray
import org.json.JSONObject

/** Connector. The files that other apps give with "Open with" or "Share". The page asks for them. */
class Incoming(private val resolver: ContentResolver) {
    private val files = ConcurrentHashMap<String, Uri>()
    private val waiting = ConcurrentLinkedQueue<String>()
    private val last = AtomicInteger()

    /** True: there is something for the page. */
    fun take(intent: Intent): Boolean {
        val uris = when (intent.action) {
            Intent.ACTION_VIEW -> listOfNotNull(intent.data)
            Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> streams(intent)
            else -> emptyList()
        }.filter { it.scheme == ContentResolver.SCHEME_CONTENT }
        for (uri in uris) last.incrementAndGet().toString().let { files[it] = uri; waiting += it }
        return uris.isNotEmpty()
    }

    /** Each file is in the list once. */
    fun list(): String {
        val list = JSONArray()
        while (true) {
            val id = waiting.poll() ?: break
            list.put(JSONObject().put("id", id).put("name", nameOf(files.getValue(id))))
        }
        return list.toString()
    }

    fun open(id: String): InputStream? = try {
        files[id]?.let(resolver::openInputStream)
    } catch (_: Exception) {
        // The other app can take the file back, or stop.
        null
    }

    private fun nameOf(uri: Uri): String {
        val name = try {
            resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
        } catch (_: Exception) {
            null
        }
        val ending = try {
            MimeTypeMap.getSingleton().getExtensionFromMimeType(resolver.getType(uri))
        } catch (_: Exception) {
            null
        }
        return arrivedName(name, ending)
    }

    @Suppress("DEPRECATION")
    private fun streams(intent: Intent): List<Uri> {
        val key = Intent.EXTRA_STREAM
        val many = intent.action == Intent.ACTION_SEND_MULTIPLE
        return when {
            many && Build.VERSION.SDK_INT >= 33 -> intent.getParcelableArrayListExtra(key, Uri::class.java).orEmpty()
            many -> intent.getParcelableArrayListExtra<Uri>(key).orEmpty()
            Build.VERSION.SDK_INT >= 33 -> listOfNotNull(intent.getParcelableExtra(key, Uri::class.java))
            else -> listOfNotNull(intent.getParcelableExtra(key))
        }
    }
}
