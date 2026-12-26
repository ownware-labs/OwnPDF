package com.ownware.ownpdf

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.webkit.MimeTypeMap
import android.webkit.ValueCallback
import android.webkit.WebChromeClient.FileChooserParams

/** Connector. Opens the file window of Android. The app sees only the files that a person picks there. */
class FilePicker(private val activity: Activity, private val request: Int) {
    private var waiting: ValueCallback<Array<Uri>>? = null

    fun open(answer: ValueCallback<Array<Uri>>, wish: FileChooserParams): Boolean {
        waiting?.onReceiveValue(null)
        waiting = answer
        val types = wish.acceptTypes.flatMap { it.split(',') }.map(String::trim).filter(String::isNotEmpty).map(::typeOf)
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, wish.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
        // A type that this phone does not know would hide good files. Then it shows all of them, and the page checks each one.
        if (types.isNotEmpty() && null !in types) intent.putExtra(Intent.EXTRA_MIME_TYPES, types.filterNotNull().distinct().toTypedArray())
        return try {
            @Suppress("DEPRECATION")
            activity.startActivityForResult(intent, request)
            true
        } catch (_: ActivityNotFoundException) {
            waiting = null
            false
        }
    }

    fun done(result: Int, data: Intent?) {
        val many = data?.clipData?.let { clip -> List(clip.itemCount) { clip.getItemAt(it).uri } }
        val uris = if (result == Activity.RESULT_OK) many ?: listOfNotNull(data?.data) else emptyList()
        waiting?.onReceiveValue(uris.toTypedArray().ifEmpty { null })
        waiting = null
    }

    private fun typeOf(wish: String): String? = if (wish.startsWith('.')) MimeTypeMap.getSingleton().getMimeTypeFromExtension(wish.drop(1)) else wish
}
