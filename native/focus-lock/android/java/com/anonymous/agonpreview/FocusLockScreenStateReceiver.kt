package com.anonymous.agonpreview

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.anonymous.agonpreview.schedule.NormalScheduleManager

/** Reconciles persisted protection after screen lock/unlock without owning session state. */
class FocusLockScreenStateReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    if (action != Intent.ACTION_SCREEN_ON && action != Intent.ACTION_SCREEN_OFF) return
    val trigger = if (action == Intent.ACTION_SCREEN_ON) "SCREEN_ON" else "SCREEN_OFF"
    Log.i("StudySakhaFocusLock", "screen_state action=$action trigger=$trigger")
    // Screen-off must not issue background service starts. Reconcile once the
    // device is interactive again; this does not own or terminate the session.
    if (action == Intent.ACTION_SCREEN_ON) {
      FocusLockAccessibilityService.instance?.refreshLimitsAndRecheck()
      NormalScheduleManager.applyBoundary(context)
    }
  }
}
