package com.ownware.ownpdf

import android.content.ContentResolver
import android.content.ContentValues
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore.MediaColumns
import android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI
import android.util.Log
import android.webkit.MimeTypeMap
import java.io.IOException
import java.io.OutputStream
import java.util.concurrent.ConcurrentHashMap

/** Connector. Writes files into the Downloads folder. Other apps see a file only when it is complete. */
class Downloads(private val resolver: ContentResolver) {
    private class Part(val uri: Uri, val out: OutputStream)

    private val parts = ConcurrentHashMap<String, Part>()

    fun begin(name: String): String? = guarded {
        // Android adds an ending when the type and the name do not agree.
        val type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"
        val facts = ContentValues().apply {
            put(MediaColumns.DISPLAY_NAME, name)
            put(MediaColumns.MIME_TYPE, type)
            put(MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            put(MediaColumns.IS_PENDING, 1)
        }
        val uri = resolver.insert(EXTERNAL_CONTENT_URI, facts) ?: throw IOException("no place")
        val out = resolver.openOutputStream(uri) ?: throw IOException("not writable")
        uri.lastPathSegment!!.also { parts[it] = Part(uri, out) }
    }

    fun write(id: String, piece: ByteArray): Boolean = guarded { parts.getValue(id).out.write(piece); true } ?: false

    /** The name of the file now. Android changes it when the folder has a file with this name. */
    fun finish(id: String): String? = guarded {
        val part = parts.getValue(id)
        part.out.close()
        resolver.update(part.uri, ContentValues().apply { put(MediaColumns.IS_PENDING, 0) }, null, null)
        parts.remove(id)
        resolver.query(part.uri, arrayOf(MediaColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
    }

    fun drop(id: String) {
        val part = parts.remove(id) ?: return
        guarded { part.out.close() }
        guarded { resolver.delete(part.uri, null, null) }
    }

    fun dropAll() = parts.keys.toList().forEach(::drop)

    /** A full or missing storage shows itself in many kinds of errors. The page tells the person. */
    private fun <T> guarded(work: () -> T): T? = try {
        work()
    } catch (error: Exception) {
        Log.w("OwnPDF", "The file could not be saved", error)
        null
    }
}
