package com.ownware.ownpdf

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

private const val KEEP = 24 * 60 * 60 * 1000L
private const val PRINT = "print-"

/**
 * Connector. The files that go to another app or to the printer. They lie in the cache of the app.
 * Each has a folder with a random name: an app that may read one file must never find a later file at the same address.
 */
class HandedFiles(private val context: Context) {
    private val root = rootOf(context)
    private val folders = ConcurrentHashMap<String, File>()

    fun forApp(id: String, name: String): Part = begin(id, name, "")
    fun forPrinter(id: String, name: String): Part = begin(id, name, PRINT)

    private fun begin(id: String, name: String, kind: String): Part {
        val folder = File(root, kind + UUID.randomUUID()).apply { mkdirs() }
        folders[id] = folder
        val file = File(folder, safeName(name))
        return object : Part {
            override val out = file.outputStream()
            override fun finish() = file.name
            override fun drop() {
                folder.deleteRecursively()
            }
        }
    }

    fun file(id: String): File? = folders[id]?.listFiles()?.singleOrNull()

    fun address(id: String): Uri? = file(id)?.let { Uri.Builder().scheme("content").authority(authorityOf(context)).appendPath(it.parentFile!!.name).appendPath(it.name).build() }

    /** The other app can need a file for a while, for example until a mail is sent. The printer does not: its window ends with the app. */
    fun clean(now: Long) = root.listFiles().orEmpty().filter { it.name.startsWith(PRINT) || now - it.lastModified() > KEEP }.forEach { it.deleteRecursively() }

    companion object {
        fun rootOf(context: Context) = File(context.cacheDir, "handed")
        fun authorityOf(context: Context) = "${context.packageName}.files"
    }
}

/** Connector. Lets another app read one of these files, and only when this app named the file to it. */
class HandedFilesProvider : ContentProvider() {
    private fun fileAt(uri: Uri): File {
        val (folder, name) = uri.pathSegments.takeIf { it.size == 2 } ?: throw FileNotFoundException()
        val root = HandedFiles.rootOf(context!!).canonicalFile
        val file = File(File(root, folder), name).canonicalFile
        if (file.parentFile?.parentFile != root || !file.isFile) throw FileNotFoundException()
        return file
    }

    override fun onCreate() = true
    override fun getType(uri: Uri) = typeOf(uri.lastPathSegment.orEmpty())

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (mode != "r") throw SecurityException("read only")
        return ParcelFileDescriptor.open(fileAt(uri), ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun query(uri: Uri, columns: Array<String>?, where: String?, values: Array<String>?, order: String?): MatrixCursor {
        val file = fileAt(uri)
        val facts = mapOf(OpenableColumns.DISPLAY_NAME to file.name, OpenableColumns.SIZE to file.length())
        val wanted = (columns ?: facts.keys.toTypedArray()).filter(facts::containsKey)
        return MatrixCursor(wanted.toTypedArray(), 1).apply { addRow(wanted.map(facts::get)) }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun update(uri: Uri, values: ContentValues?, where: String?, args: Array<String>?) = 0
    override fun delete(uri: Uri, where: String?, args: Array<String>?) = 0
}
