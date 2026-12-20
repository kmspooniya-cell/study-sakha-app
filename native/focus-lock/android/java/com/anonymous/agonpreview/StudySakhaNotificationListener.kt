package com.anonymous.agonpreview

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class StudySakhaNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) {
    if (sbn.isOngoing) return
    if ((sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
    runCatching {
      DeviceUsageAnalyticsNotificationStore(this).use { store ->
        store.record(sbn.packageName, sbn.postTime)
      }
    }
  }
}
