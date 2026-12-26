package com.ownware.ownpdf

import android.Manifest.permission.CAMERA
import android.app.Activity
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.webkit.PermissionRequest
import android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE

/** Connector. The page asks for the camera, and Android asks the person at the first use. Nothing else is ever allowed. */
class CameraDoor(private val activity: Activity, private val request: Int) {
    private var waiting: PermissionRequest? = null

    fun ask(wish: PermissionRequest) {
        if (!wish.resources.contentEquals(arrayOf(RESOURCE_VIDEO_CAPTURE)) || appFile(wish.origin.toString()) == null) return wish.deny()
        if (activity.checkSelfPermission(CAMERA) == PERMISSION_GRANTED) return wish.grant(arrayOf(RESOURCE_VIDEO_CAPTURE))
        waiting?.deny()
        waiting = wish
        activity.requestPermissions(arrayOf(CAMERA), request)
    }

    fun forget(wish: PermissionRequest) {
        if (waiting == wish) waiting = null
    }

    fun done() {
        val wish = waiting ?: return
        waiting = null
        if (activity.checkSelfPermission(CAMERA) == PERMISSION_GRANTED) wish.grant(arrayOf(RESOURCE_VIDEO_CAPTURE)) else wish.deny()
    }
}
