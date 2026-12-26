package com.ownware.ownpdf

import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONArray

/** What the page wants from the window. Each function runs on the thread of the window. */
class WindowActs(val look: (dark: Boolean) -> Unit, val share: (ids: List<String>) -> Unit, val print: (id: String) -> Unit)

/**
 * Connector. The functions that the page can call, see src/engines/device.ts. Only the app itself is ever loaded, so no other page can reach them.
 * The page calls from its own thread.
 */
class PageDoor(private val outbox: Outbox, private val incoming: Incoming, private val acts: WindowActs, private val onWindow: (() -> Unit) -> Unit) {
    @JavascriptInterface fun begin(name: String, use: String): String = outbox.begin(name, use).orEmpty()
    @JavascriptInterface fun write(id: String, piece: String): Boolean = outbox.write(id, Base64.decode(piece, Base64.DEFAULT))
    @JavascriptInterface fun finish(id: String): String = outbox.finish(id).orEmpty()
    @JavascriptInterface fun drop(id: String) = outbox.drop(id)
    @JavascriptInterface fun share(ids: String) = JSONArray(ids).let { list -> List(list.length(), list::getString) }.let { onWindow { acts.share(it) } }
    @JavascriptInterface fun print(id: String) = onWindow { acts.print(id) }
    @JavascriptInterface fun arrived(): String = incoming.list()
    @JavascriptInterface fun look(dark: Boolean) = onWindow { acts.look(dark) }
}
