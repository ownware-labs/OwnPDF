package com.ownware.ownpdf

/** Logic. Names for files that go to other apps or come from them. */

private const val LONGEST = 120
private const val NOT_ALLOWED = "/\\:*?\"<>|"

/** A name that every app can store. The ending stays, also when the name is too long. */
fun safeName(name: String): String {
    val clean = name.map { if (it in NOT_ALLOWED || it.isISOControl()) '_' else it }.joinToString("").trim().trimStart('.')
    if (clean.isEmpty()) return "file"
    if (clean.length <= LONGEST) return clean
    val end = clean.substringAfterLast('.', "").let { if (it.length in 1..10) ".$it" else "" }
    return clean.take(LONGEST - end.length) + end
}

/** Some apps give a file without a name or without an ending. "ending" is the usual one for its type, or null. */
fun arrivedName(name: String?, ending: String?): String {
    val clean = safeName(name.orEmpty().ifBlank { "document" })
    return if (ending == null || '.' in clean) clean else "$clean.$ending"
}
