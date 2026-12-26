package com.ownware.ownpdf

import android.app.Activity
import android.content.ClipData
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import kotlin.concurrent.thread

/** Connector. Gives finished files to another app or to the print window of Android. */
class OtherApps(private val activity: Activity, private val files: HandedFiles) {
    fun share(ids: List<String>): Boolean {
        val uris = ids.mapNotNull(files::address)
        if (uris.isEmpty()) return false
        val types = uris.map { typeOf(it.lastPathSegment.orEmpty()) }.distinct()
        val send = Intent(if (uris.size == 1) Intent.ACTION_SEND else Intent.ACTION_SEND_MULTIPLE).setType(types.singleOrNull() ?: "*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        if (uris.size == 1) send.putExtra(Intent.EXTRA_STREAM, uris[0]) else send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
        // The right to read belongs to this list.
        send.clipData = ClipData.newRawUri(null, uris[0]).apply { uris.drop(1).forEach { addItem(ClipData.Item(it)) } }
        val itself = arrayOf(ComponentName(activity, MainActivity::class.java))
        activity.startActivity(Intent.createChooser(send, null).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, itself))
        return true
    }

    fun print(id: String): Boolean {
        val file = files.file(id) ?: return false
        activity.getSystemService(PrintManager::class.java).print(file.name, PdfPrint(file), null)
        return true
    }

    /** Gives the PDF as it is, so the text stays sharp. */
    private inner class PdfPrint(private val file: File) : PrintDocumentAdapter() {
        override fun onLayout(old: PrintAttributes?, new: PrintAttributes, cancel: CancellationSignal, answer: LayoutResultCallback, extras: Bundle?) {
            if (cancel.isCanceled) return answer.onLayoutCancelled()
            answer.onLayoutFinished(PrintDocumentInfo.Builder(file.name).setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), false)
        }

        override fun onWrite(pages: Array<PageRange>, to: ParcelFileDescriptor, cancel: CancellationSignal, answer: WriteResultCallback) {
            thread {
                val done = try {
                    file.inputStream().use { from -> FileOutputStream(to.fileDescriptor).use(from::copyTo) }
                    true
                } catch (_: IOException) {
                    false
                }
                activity.runOnUiThread { if (done) answer.onWriteFinished(arrayOf(PageRange.ALL_PAGES)) else answer.onWriteFailed(null) }
            }
        }

        /** The print window closed. The copy can be one without the password of the original, so it must not stay. */
        override fun onFinish() {
            file.parentFile?.deleteRecursively()
        }
    }
}
