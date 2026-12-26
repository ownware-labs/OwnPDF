package com.ownware.ownpdf

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Insets
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowInsets
import android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
import android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT

private const val PICK = 1
private const val CAMERA = 2

/** UI connector. One window with the web app in it. */
class MainActivity : Activity() {
    private lateinit var frame: FrameLayout
    private var page: WebView? = null
    private val incoming by lazy { Incoming(contentResolver) }
    private val server by lazy { AppServer(assets, incoming) }
    private val picker by lazy { FilePicker(this, PICK) }
    private val camera by lazy { CameraDoor(this, CAMERA) }
    private val handed by lazy { HandedFiles(this) }
    private val others by lazy { OtherApps(this, handed) }
    private val outbox by lazy {
        Outbox(mapOf("save" to { _, name -> Downloads(contentResolver).begin(name) }, "share" to handed::forApp, "print" to handed::forPrinter))
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        frame = FrameLayout(this)
        // Android draws the app behind the bars of the system and the keyboard, so the page gets the free part only.
        frame.setOnApplyWindowInsetsListener { view, insets -> pad(view, insets) }
        setContentView(frame)
        ServiceWorkerController.getInstance().setServiceWorkerClient(object : ServiceWorkerClient() {
            override fun shouldInterceptRequest(request: WebResourceRequest) = server.answer(request.url.toString())
        })
        // Android starts the app with the same file again when somebody comes back to it later. That is not a new file.
        if (state == null && intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) incoming.take(intent)
        handed.clean(System.currentTimeMillis())
        showPage()
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(PRIORITY_DEFAULT, ::goBack)
        if (state == null && isOldWebView(WebView.getCurrentWebViewPackage()?.versionName)) say(R.string.old_webview)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun showPage() {
        val view = WebView(this)
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            builtInZoomControls = true
            displayZoomControls = false
        }
        view.setBackgroundColor(getColor(android.R.color.transparent))
        view.addJavascriptInterface(PageDoor(outbox, incoming, WindowActs(::look, others::share, others::print)) { act -> runOnUiThread(act) }, "OwnPDFShell")
        view.webViewClient = Client()
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, answer: ValueCallback<Array<Uri>>, wish: FileChooserParams) = picker.open(answer, wish)
            override fun onPermissionRequest(wish: PermissionRequest) = camera.ask(wish)
            override fun onPermissionRequestCanceled(wish: PermissionRequest) = camera.forget(wish)
        }
        frame.addView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        page = view
        view.loadUrl(HOME)
    }

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = server.answer(request.url.toString())

        /** A link in a PDF opens in the browser of the phone, when the person touches it. */
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val address = request.url.toString()
            if (address.startsWith(HOME)) return false
            if (request.hasGesture() && isWebLink(address)) try {
                startActivity(Intent(Intent.ACTION_VIEW, request.url))
            } catch (_: ActivityNotFoundException) {
                // The phone has no browser. Then a link leads nowhere.
            }
            return true
        }

        /** The engine of the page stopped, most often because the memory was full. Without this, the whole app would stop. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            frame.removeView(view)
            view.destroy()
            outbox.dropAll()
            showPage()
            say(R.string.started_again)
            return true
        }
    }

    private fun look(dark: Boolean) {
        frame.setBackgroundColor(getColor(if (dark) R.color.page_dark else R.color.page))
        if (Build.VERSION.SDK_INT >= 30) {
            val light = APPEARANCE_LIGHT_STATUS_BARS or APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (dark) 0 else light, light)
        } else {
            @Suppress("DEPRECATION")
            frame.systemUiVisibility = if (dark) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        }
    }

    private fun pad(view: View, insets: WindowInsets): WindowInsets {
        // Before Android 11, the system keeps the app away from the bars itself.
        if (Build.VERSION.SDK_INT < 30) return view.onApplyWindowInsets(insets)
        val free: Insets = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
        view.setPadding(free.left, free.top, free.right, free.bottom)
        return WindowInsets.CONSUMED
    }

    /** The page knows what is open, so it decides first. */
    private fun goBack() {
        val view = page ?: return finish()
        view.evaluateJavascript("window.ownpdfBack ? window.ownpdfBack() : false") { done -> if (done != "true") moveTaskToBack(true) }
    }

    @Deprecated("Android 12 and older call this one.")
    override fun onBackPressed() = goBack()

    @Deprecated("The new way needs one more library.")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        if (request == PICK) picker.done(result, data)
    }

    override fun onRequestPermissionsResult(request: Int, names: Array<String>, results: IntArray) {
        if (request == CAMERA) camera.done()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (incoming.take(intent)) page?.evaluateJavascript("window.ownpdfArrived && window.ownpdfArrived()", null)
    }

    private fun say(text: Int) {
        AlertDialog.Builder(this).setMessage(text).setPositiveButton(R.string.ok, null).show()
    }

    override fun onDestroy() {
        outbox.dropAll()
        page?.destroy()
        page = null
        super.onDestroy()
    }
}
