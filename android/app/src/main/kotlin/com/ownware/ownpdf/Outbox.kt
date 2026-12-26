package com.ownware.ownpdf

import android.util.Log
import java.io.OutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/** One file that the page is writing. */
interface Part {
    val out: OutputStream

    /** The file is complete. The answer is the name that it has now. */
    fun finish(): String?
    fun drop()
}

/** Connector. Takes files from the page piece by piece, for the place that the page names. */
class Outbox(private val places: Map<String, (String, String) -> Part>) {
    private val parts = ConcurrentHashMap<String, Part>()
    private val last = AtomicInteger()

    fun begin(name: String, use: String): String? = guarded {
        last.incrementAndGet().toString().also { parts[it] = places.getValue(use)(it, name) }
    }

    fun write(id: String, piece: ByteArray): Boolean = guarded { parts.getValue(id).out.write(piece); true } ?: false

    fun finish(id: String): String? = guarded {
        val part = parts.getValue(id)
        part.out.close()
        part.finish().also { parts.remove(id) }
    }

    fun drop(id: String) {
        val part = parts.remove(id) ?: return
        guarded { part.out.close() }
        guarded { part.drop() }
    }

    fun dropAll() = parts.keys.toList().forEach(::drop)

    /** A full or missing storage shows itself in many kinds of errors. The page tells the person. */
    private fun <T> guarded(work: () -> T): T? = try {
        work()
    } catch (error: Exception) {
        Log.w("OwnPDF", "The file could not be written", error)
        null
    }
}
