package com.ownware.ownpdf

import android.annotation.SuppressLint
import android.content.ContentResolver
import android.content.ContentValues
import android.os.Environment
import android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI
import android.provider.MediaStore.MediaColumns
import java.io.IOException
import java.io.OutputStream

/** Connector. Writes into the Downloads folder. Other apps see a file only when it is complete. */
class Downloads(private val resolver: ContentResolver) {
    // The outbox closes the stream.
    @SuppressLint("Recycle")
    fun begin(name: String): Part {
        val facts = ContentValues().apply {
            put(MediaColumns.DISPLAY_NAME, name)
            // Android adds an ending when the type and the name do not agree.
            put(MediaColumns.MIME_TYPE, typeOf(name))
            put(MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            put(MediaColumns.IS_PENDING, 1)
        }
        val uri = resolver.insert(EXTERNAL_CONTENT_URI, facts) ?: throw IOException("no place")
        val stream = resolver.openOutputStream(uri)
        if (stream == null) {
            resolver.delete(uri, null, null)
            throw IOException("not writable")
        }
        return object : Part {
            override val out: OutputStream = stream

            /** Android changes the name when the folder has a file with this name. */
            override fun finish(): String? {
                resolver.update(uri, ContentValues().apply { put(MediaColumns.IS_PENDING, 0) }, null, null)
                return resolver.query(uri, arrayOf(MediaColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
            }

            override fun drop() {
                resolver.delete(uri, null, null)
            }
        }
    }
}
