package com.anonymous.agonpreview.vpn

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import android.os.Build
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule

class InternetProtectionModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext), ActivityEventListener {
  companion object {
    private const val REQUEST_CODE = 9412
    private const val EVENT = "StudySakhaVpnStateChanged"
    @Volatile private var currentContext: ReactApplicationContext? = null
    fun emitVpnState(status: String, reason: String) {
      val ctx = currentContext ?: return
      if (!ctx.hasActiveReactInstance()) return
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(EVENT, Arguments.createMap().apply {
        putString("status", status); putString("reason", reason); putBoolean("vpnPermissionGranted", VpnService.prepare(ctx) == null)
        putBoolean("vpnRunning", FocusInternetVpnService.isRunning); putBoolean("vpnDisconnected", FocusInternetVpnService.wasRevokedOrDisconnected)
        putInt("activeBlockedCount", FocusInternetVpnService.activeBlockedPackages.size)
      })
    }
  }
  private var pending: Promise? = null
  init { currentContext = reactContext; reactContext.addActivityEventListener(this) }
  override fun getName() = "InternetProtectionModule"
  @ReactMethod fun getStatus(promise: Promise) { try { promise.resolve(status()) } catch (e: Exception) { promise.reject("VPN_STATUS_ERROR", e.message, e) } }
  @ReactMethod fun requestVpnPermission(promise: Promise) {
    val intent = VpnService.prepare(reactContext)
    if (intent == null) { FocusInternetVpnService.clearDisconnectedFlag(); promise.resolve(true); return }
    val activity = reactApplicationContext.currentActivity ?: run { promise.resolve(false); return }
    pending?.resolve(false); pending = promise
    try { activity.startActivityForResult(intent, REQUEST_CODE) } catch (e: Exception) { pending = null; promise.reject("VPN_PREPARE_ERROR", e.message, e) }
  }
  @ReactMethod fun syncBlockedPackages(packages: ReadableArray, enabled: Boolean, sessionId: String?, promise: Promise) {
    try {
      val list = ArrayList<String>(); for (i in 0 until packages.size()) packages.getString(i)?.let { if (it.isNotBlank() && it != reactContext.packageName) list.add(it) }
      val requested = list.toSet()
      val requestId = FocusInternetVpnService.nextRequestId()
      if (!enabled || list.isEmpty()) {
        if (!FocusInternetVpnService.isRunning && FocusInternetVpnService.activeBlockedPackages.isEmpty()) {
          promise.resolve(result(true, false, false, 0)); return
        }
        val stopIntent = Intent(reactContext, FocusInternetVpnService::class.java)
          .setAction(FocusInternetVpnService.ACTION_STOP)
          .putExtra(FocusInternetVpnService.EXTRA_REQUEST_ID, requestId)
          .putExtra(FocusInternetVpnService.EXTRA_TRIGGER, "JS_SYNC_STOP")
          .putExtra(FocusInternetVpnService.EXTRA_SESSION_ID, sessionId)
        reactContext.startService(stopIntent)
        promise.resolve(result(true, FocusInternetVpnService.isRunning.not(), false, 0)); return
      }
      if (
        FocusInternetVpnService.isRunning &&
        !FocusInternetVpnService.wasRevokedOrDisconnected &&
        FocusInternetVpnService.activeBlockedPackages == requested &&
        (sessionId == null || FocusInternetVpnService.activeSessionId == sessionId)
      ) {
        promise.resolve(result(true, true, false, requested.size)); return
      }
      if (VpnService.prepare(reactContext) != null) { promise.resolve(result(false, false, true, 0)); return }
      val intent = Intent(reactContext, FocusInternetVpnService::class.java).setAction(FocusInternetVpnService.ACTION_START_OR_UPDATE)
        .putExtra(FocusInternetVpnService.EXTRA_REQUEST_ID, requestId)
        .putExtra(FocusInternetVpnService.EXTRA_TRIGGER, "JS_SYNC_START")
        .putExtra(FocusInternetVpnService.EXTRA_SESSION_ID, sessionId)
        .putStringArrayListExtra(FocusInternetVpnService.EXTRA_BLOCKED_PACKAGES, list)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) reactContext.startForegroundService(intent) else reactContext.startService(intent)
      FocusInternetVpnService.clearDisconnectedFlag(); promise.resolve(result(true, FocusInternetVpnService.isRunning && FocusInternetVpnService.activeBlockedPackages == list.toSet(), false, list.size))
    } catch (e: Exception) { promise.reject("VPN_SYNC_ERROR", e.message, e) }
  }
  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Int) {}
  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) { if (requestCode == REQUEST_CODE) { val granted = resultCode == Activity.RESULT_OK; if (granted) FocusInternetVpnService.clearDisconnectedFlag(); pending?.resolve(granted); pending = null } }
  override fun onNewIntent(intent: Intent) {}
  private fun status(): WritableMap = Arguments.createMap().apply { putBoolean("vpnPermissionGranted", VpnService.prepare(reactContext) == null); putBoolean("vpnRunning", FocusInternetVpnService.isRunning); putBoolean("vpnDisconnected", FocusInternetVpnService.wasRevokedOrDisconnected || VpnService.prepare(reactContext) != null); putInt("activeBlockedCount", FocusInternetVpnService.activeBlockedPackages.size); putBoolean("vpnConnected", FocusInternetVpnService.isRunning && !FocusInternetVpnService.wasRevokedOrDisconnected); putBoolean("networkFilteringReady", FocusInternetVpnService.isRunning && FocusInternetVpnService.activeBlockedPackages.isNotEmpty() && !FocusInternetVpnService.wasRevokedOrDisconnected); putString("protectionState", FocusInternetVpnService.protectionState); putLong("lastSuccessfulVerification", FocusInternetVpnService.lastSuccessfulVerification); FocusInternetVpnService.activeSessionId?.let { putString("activeSessionId", it) }; putString("selfPackageName", reactContext.packageName) }
  private fun result(permission: Boolean, running: Boolean, disconnected: Boolean, count: Int): WritableMap = Arguments.createMap().apply { putBoolean("vpnPermissionGranted", permission); putBoolean("vpnRunning", running); putBoolean("vpnDisconnected", disconnected); putInt("activeBlockedCount", count); putBoolean("vpnConnected", running && !disconnected); putBoolean("networkFilteringReady", running && count > 0 && !disconnected); putString("protectionState", FocusInternetVpnService.protectionState); putLong("lastSuccessfulVerification", FocusInternetVpnService.lastSuccessfulVerification); FocusInternetVpnService.activeSessionId?.let { putString("activeSessionId", it) } }
}
