package com.ownware.ownpdf

import android.webkit.MimeTypeMap

/** Connector. Asks Android for the type that belongs to the ending of a name. */
fun typeOf(name: String): String =
    MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"
