package com.ownware.ownpdf

/**
 * Logic. The address of the app inside the WebView. ".invalid" exists in no network, so nothing outside can answer for it.
 * It must never change: the language and the saved workflows of a person belong to this address.
 */
const val HOME = "https://app.ownpdf.invalid/"

data class AppFile(val path: String, val type: String)

private val TYPES = mapOf(
    "html" to "text/html", "js" to "text/javascript", "mjs" to "text/javascript", "css" to "text/css", "json" to "application/json",
    "wasm" to "application/wasm", "svg" to "image/svg+xml", "png" to "image/png", "woff2" to "font/woff2", "ttf" to "font/ttf", "otf" to "font/otf",
    "webmanifest" to "application/manifest+json",
)

/** The file of the app that belongs to an address. Null: the address leads out of the app. Inside the app, no name ends in ".gz". */
fun appFile(address: String): AppFile? {
    if (!address.startsWith(HOME)) return null
    val path = address.removePrefix(HOME).substringBefore('#').substringBefore('?').ifEmpty { "index.html" }
    if (path.split('/').any { it.isEmpty() || it == "." || it == ".." }) return null
    return AppFile(path.removeSuffix(".gz"), TYPES[path.substringAfterLast('.', "").lowercase()] ?: "application/octet-stream")
}

/** The page reads a file from another app at this address. The answer is its number, or null for every other address. */
fun arrivedId(address: String): String? =
    address.removePrefix("${HOME}incoming/").takeIf { it != address && it.isNotEmpty() && it.all { c -> c in '0'..'9' } }

/** A link that a person can open in the browser of the phone. */
fun isWebLink(address: String): Boolean = address.startsWith("https://") || address.startsWith("http://")

/** The oldest WebView that the tests of the app have seen. */
private const val OLDEST = 133

/** Null as version: the phone does not say which one it has. */
fun isOldWebView(version: String?): Boolean = (version?.substringBefore('.')?.toIntOrNull() ?: OLDEST) < OLDEST
