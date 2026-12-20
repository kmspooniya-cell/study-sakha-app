package com.anonymous.agonpreview

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.ComponentName
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.roundToInt

class DeviceUsageAnalyticsModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private val executor = Executors.newSingleThreadExecutor()
  private val packageManager get() = reactContext.packageManager
  private val notificationStore by lazy { DeviceUsageAnalyticsNotificationStore(reactContext) }

  override fun getName() = "StudySakhaDeviceUsageAnalytics"

  @ReactMethod
  fun getPermissionState(promise: Promise) {
    promise.resolve(Arguments.createMap().apply {
      putBoolean("usageAccess", hasUsageAccessPermission())
      putBoolean("notificationAccess", hasNotificationAccessPermission())
      putBoolean("android", true)
    })
  }

  @ReactMethod
  fun openUsageAccessSettings(promise: Promise) = openSettings(Settings.ACTION_USAGE_ACCESS_SETTINGS, promise, true)

  @ReactMethod
  fun openNotificationAccessSettings(promise: Promise) = openSettings(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS, promise, false)

  @ReactMethod
  fun getAnalyticsSnapshot(period: String, promise: Promise) {
    executor.execute {
      try {
        if (!hasUsageAccessPermission()) {
          promise.resolve(Arguments.createMap().apply {
            putBoolean("usageAccess", false)
            putBoolean("notificationAccess", hasNotificationAccessPermission())
          })
          return@execute
        }
        val result = buildSnapshot(period)
        result.putBoolean("usageAccess", true)
        result.putBoolean("notificationAccess", hasNotificationAccessPermission())
        promise.resolve(result)
      } catch (error: Throwable) {
        promise.reject("E_ANALYTICS_QUERY", error.message ?: "Device usage data could not be read.", error)
      }
    }
  }

  private fun buildSnapshot(period: String): WritableMap {
    val currentWindow = periodWindow(period, false)
    val previousWindow = periodWindow(period, true)
    val current = aggregate(currentWindow.first, currentWindow.second)
    val previous = aggregate(previousWindow.first, previousWindow.second)
    val weekly = aggregate(startOfDay(System.currentTimeMillis()) - 6L * DAY_MS, System.currentTimeMillis())
    val apps = launcherApps()
    val currentNotif = notificationStore.countByPackage(currentWindow.first, currentWindow.second)
    val previousNotif = notificationStore.countByPackage(previousWindow.first, previousWindow.second)
    val currentHourNotif = notificationStore.countByHour(currentWindow.first, currentWindow.second)
    val periodDays = if (period == "today" || period == "yesterday") 1 else if (period == "7days") 7 else 30
    val snapshot = Arguments.createMap()
    snapshot.putBoolean("isHistoryPartial", period == "30days" && current.firstEventMs > 0L && current.firstEventMs > currentWindow.first + 24L * HOUR_MS)
    snapshot.putMap("current", periodMap(period, currentWindow.first, currentWindow.second, current, previous, apps, currentNotif, currentHourNotif, periodDays, weekly))
    snapshot.putInt("previousTotalMins", minutes(previous.totalMs))
    snapshot.putMap("previousNotifications", mapToIntMap(previousNotif))
    return snapshot
  }

  private fun periodMap(
    period: String,
    startMs: Long,
    endMs: Long,
    current: UsageAggregate,
    previous: UsageAggregate,
    apps: List<AppInfo>,
    notificationCounts: Map<String, Int>,
    hourlyNotifications: Map<Long, Int>,
    days: Int,
    weekly: UsageAggregate,
  ): WritableMap {
    val result = Arguments.createMap()
    result.putString("label", when (period) { "today" -> "Today"; "yesterday" -> "Yesterday"; "7days" -> "7 Days"; else -> "30 Days" })
    result.putString("dateRange", dateRange(startMs, endMs, period))
    result.putString("prevLabel", when (period) { "today" -> "yesterday"; "yesterday" -> "prior day"; "7days" -> "previous 7 days"; else -> "previous 30 days" })
    result.putString("prevMetricLabel", when (period) { "today" -> "Previous Day"; "yesterday" -> "Prior Day"; "7days" -> "Prev 7 Days"; else -> "Prev 30 Days" })
    result.putInt("daysCount", days)
    result.putInt("appsUsedCount", current.appMs.count { it.value > 0L })
    result.putInt("prevTotalMins", minutes(previous.totalMs))
    result.putDouble("dailyAvgMins", if (days == 0) 0.0 else minutes(current.totalMs).toDouble() / days)
    result.putDouble("activeHours", current.totalMs / HOUR_MS.toDouble())
    result.putString("barTitle", when (period) { "7days" -> "Weekly Screen Time"; "30days" -> "30-Day Screen Time Trend"; else -> "Hourly Screen Time" })
    result.putString("barSubtitle", when (period) { "7days" -> "Daily usage · Tap a day"; "30days" -> "Daily usage · Tap a date"; else -> "Tap any bar to inspect duration" })
    val bar = timeline(current, startMs, endMs, period)
    result.putArray("barLabels", bar.first)
    result.putArray("barValues", bar.second)
    result.putString("peakPeriodName", peakName(current, period))
    val notifTimeline = notificationTimeline(hourlyNotifications, startMs, endMs, period)
    result.putArray("notifTrendLabels", notifTimeline.first)
    result.putArray("notifTrendValues", notifTimeline.second)
    result.putMap("device", deviceMap(current, previous, startMs, endMs, period))
    result.putMap("focus", Arguments.createMap().apply {
      putInt("sessions", 0); putInt("focusMins", 0); putInt("distractionChangePct", 0)
      putArray("compLabels", Arguments.createArray()); putArray("inFocusSeries", Arguments.createArray()); putArray("outsideSeries", Arguments.createArray())
    })
    val appArray = Arguments.createArray()
    apps.forEach { app ->
      val stats = Arguments.createMap().apply {
        putString("id", app.packageName)
        putString("name", app.name)
        putString("category", app.category)
        putBoolean("restrictedInFocus", false)
        putString("peakWindow", appPeakWindow(weekly, app.packageName))
        putArray("weeklyMins", weeklyDailyValues(weekly, app.packageName, false))
        putArray("weeklyNotifs", weeklyNotificationValues(app.packageName))
        putString("iconBase64", app.iconBase64 ?: "")
        putInt("mins", minutes(current.appMs[app.packageName] ?: 0L))
        putInt("notifs", notificationCounts[app.packageName] ?: 0)
        putInt("prevMins", minutes(previous.appMs[app.packageName] ?: 0L))
      }
      appArray.pushMap(stats)
    }
    result.putArray("apps", appArray)
    return result
  }

  private fun deviceMap(current: UsageAggregate, previous: UsageAggregate, startMs: Long, endMs: Long, period: String): WritableMap {
    val supported = Build.VERSION.SDK_INT >= 28 && current.unlocks > 0
    val trend = timeline(current, startMs, endMs, period, unlocks = true)
    return Arguments.createMap().apply {
      putBoolean("supported", supported)
      putInt("unlocks", current.unlocks)
      putString("unlockDelta", signed(current.unlocks - previous.unlocks) + " vs " + if (period == "today") "yesterday" else "previous period")
      putInt("sessions", current.sessions)
      putString("avgSession", "Avg " + formatDuration(current.sessionDurationMs / current.sessions.coerceAtLeast(1)))
      putString("firstActivity", formatActivityTime(current.firstActivityMs, period))
      putString("lastActivity", formatActivityTime(current.lastActivityMs, period))
      putArray("trendLabels", trend.first)
      putArray("trendValues", trend.second)
    }
  }

  private fun aggregate(startMs: Long, endMs: Long): UsageAggregate {
    val manager = reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val appPackages = launcherApps().map { it.packageName }.toSet()
    val aggregate = UsageAggregate(startMs, endMs)
    val events = manager.queryEvents(startMs, endMs) ?: return aggregate
    val active = mutableMapOf<String, Long>()
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val packageName = event.packageName ?: continue
      val timestamp = event.timeStamp.coerceIn(startMs, endMs)
      if (packageName in appPackages && aggregate.firstEventMs == 0L) aggregate.firstEventMs = timestamp
      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED, UsageEvents.Event.MOVE_TO_FOREGROUND -> {
          if (!appPackages.contains(packageName)) continue
          active.forEach { (pkg, opened) -> if (pkg != packageName) aggregate.add(pkg, opened, timestamp) }
          if (aggregate.lastForegroundMs == 0L || timestamp - aggregate.lastForegroundMs > 2L * 60L * 1000L) aggregate.sessions++
          aggregate.lastForegroundMs = timestamp
          active.clear(); active[packageName] = timestamp
          aggregate.firstActivityMs = if (aggregate.firstActivityMs == 0L) timestamp else minOf(aggregate.firstActivityMs, timestamp)
          aggregate.lastActivityMs = maxOf(aggregate.lastActivityMs, timestamp)
        }
        UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED, UsageEvents.Event.MOVE_TO_BACKGROUND -> {
          active.remove(packageName)?.let { aggregate.add(packageName, it, timestamp) }
        }
        UsageEvents.Event.SCREEN_NON_INTERACTIVE, UsageEvents.Event.KEYGUARD_SHOWN -> {
          active.forEach { (pkg, opened) -> aggregate.add(pkg, opened, timestamp) }
          active.clear()
          aggregate.lastForegroundMs = 0L
        }
        UsageEvents.Event.KEYGUARD_HIDDEN -> {
          aggregate.unlocks++
          val bucket = if (endMs - startMs <= 2L * DAY_MS) ((timestamp - startMs) / (2L * HOUR_MS)).toInt() else ((timestamp - startMs) / DAY_MS).toInt()
          aggregate.unlockBuckets[bucket] = (aggregate.unlockBuckets[bucket] ?: 0) + 1
        }
      }
    }
    active.forEach { (pkg, opened) -> aggregate.add(pkg, opened, endMs) }
    if (endMs - startMs >= 29L * DAY_MS && aggregate.firstEventMs > startMs + DAY_MS) {
      fillHistoricalUsage(aggregate, startMs, minOf(endMs, aggregate.firstEventMs))
    }
    aggregate.finishSessions()
    return aggregate
  }

  private fun fillHistoricalUsage(aggregate: UsageAggregate, startMs: Long, endMs: Long) {
    val manager = reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val packages = launcherApps().map { it.packageName }.toSet()
    manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startMs, endMs).orEmpty().forEach { stat ->
      if (stat.packageName !in packages || stat.totalTimeInForeground <= 0L) return@forEach
      val anchor = maxOf(startMs, stat.firstTimeStamp)
      val duration = minOf(stat.totalTimeInForeground, maxOf(0L, endMs - anchor))
      if (duration > 0L) aggregate.add(stat.packageName, anchor, anchor + duration)
    }
  }

  private fun openSettings(action: String, promise: Promise, appSpecific: Boolean) {
    try {
      val intent = if (appSpecific) Intent(action, Uri.parse("package:${reactContext.packageName}")) else Intent(action)
      reactContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      promise.resolve(null)
    } catch (error: Throwable) {
      try {
        reactContext.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        promise.resolve(null)
      } catch (fallback: Throwable) {
        promise.reject("E_SETTINGS", "Android settings could not be opened.", fallback)
      }
    }
  }

  private fun hasUsageAccessPermission(): Boolean {
    val appOps = reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= 29) appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactContext.packageName) else appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactContext.packageName)
    if (mode == AppOpsManager.MODE_ALLOWED) return true
    val manager = reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    return runCatching { manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, System.currentTimeMillis() - DAY_MS, System.currentTimeMillis()).isNotEmpty() }.getOrDefault(false)
  }

  private fun hasNotificationAccessPermission(): Boolean {
    val enabled = Settings.Secure.getString(reactContext.contentResolver, "enabled_notification_listeners") ?: return false
    return enabled.split(':').any { ComponentName.unflattenFromString(it)?.packageName == reactContext.packageName }
  }

  private fun launcherApps(): List<AppInfo> {
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return packageManager.queryIntentActivities(intent, PackageManager.MATCH_ALL)
      .map { it.activityInfo.applicationInfo }
      .distinctBy { it.packageName }
      .filterNot { isNoisePackage(it.packageName) }
      .map { info -> AppInfo(info.packageName, packageManager.getApplicationLabel(info).toString(), classify(info), iconAsBase64(info)) }
      .sortedBy { it.name.lowercase(Locale.getDefault()) }
  }

  private fun classify(info: ApplicationInfo): String {
    val text = (info.packageName + " " + packageManager.getApplicationLabel(info)).lowercase(Locale.getDefault())
    if (info.packageName == reactContext.packageName || listOf("unacademy", "physicswallah", "pw", "allen", "testbook", "adda247", "byju", "khanacademy", "anki", "duolingo", "coursera", "udemy", "scholar", "wikipedia").any { text.contains(it) }) return "Education"
    if (listOf("instagram", "youtube", "whatsapp", "telegram", "snapchat", "facebook", "twitter", "reddit", "threads", "netflix", "spotify", "saavn", "bgmi", "freefire", "game").any { text.contains(it) }) return "Social & Entertainment"
    if (info.category == ApplicationInfo.CATEGORY_PRODUCTIVITY || listOf("chatgpt", "gemini", "claude", "notion", "chrome", "google", "docs", "drive", "sheets", "acrobat", "camscanner", "office", "forest", "obsidian", "calculator", "calendar").any { text.contains(it) }) return "Productivity"
    return "Other"
  }

  private fun iconAsBase64(info: ApplicationInfo): String? = runCatching {
    val drawable = packageManager.getApplicationIcon(info)
    val width = drawable.intrinsicWidth.coerceAtLeast(1); val height = drawable.intrinsicHeight.coerceAtLeast(1)
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    drawable.setBounds(0, 0, width, height); drawable.draw(Canvas(bitmap))
    val output = ByteArrayOutputStream(); bitmap.compress(Bitmap.CompressFormat.PNG, 90, output)
    "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
  }.getOrNull()

  private fun isNoisePackage(packageName: String) = packageName in setOf("android", "com.android.systemui", "com.android.settings", "com.google.android.permissioncontroller", "com.android.packageinstaller")

  private fun periodWindow(period: String, previous: Boolean): Pair<Long, Long> {
    val calendar = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }
    val days = if (period == "today" || period == "yesterday") 1 else if (period == "7days") 7 else 30
    val offset = if (period == "yesterday") 1 else 0
    calendar.add(Calendar.DAY_OF_YEAR, -(offset + if (previous) days else 0))
    val start = calendar.timeInMillis
    calendar.add(Calendar.DAY_OF_YEAR, days)
    return start to if (!previous && period != "yesterday") System.currentTimeMillis() else calendar.timeInMillis
  }

  private fun minutes(ms: Long) = (ms / 60000.0).roundToInt()
  private fun signed(value: Int) = if (value >= 0) "+$value" else value.toString()
  private fun formatDuration(ms: Long) = "${ms / 60000}m ${((ms % 60000) / 1000).toString().padStart(2, '0')}s"
  private fun formatActivityTime(ms: Long, period: String): String = if (ms == 0L) "—" else SimpleDateFormat(if (period == "today" || period == "yesterday") "h:mm a" else "h:mm a", Locale.getDefault()).format(Date(ms))
  private fun dateRange(start: Long, end: Long, period: String): String = if (period == "today" || period == "yesterday") SimpleDateFormat("EEE, MMM d, yyyy", Locale.getDefault()).format(Date(start)) else SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(start)) + " – " + SimpleDateFormat("MMM d, yyyy", Locale.getDefault()).format(Date(end - 1))

  private fun timeline(aggregate: UsageAggregate, start: Long, end: Long, period: String, unlocks: Boolean = false): Pair<WritableArray, WritableArray> {
    val labels = Arguments.createArray(); val values = Arguments.createArray()
    val count = if (period == "today" || period == "yesterday") 12 else if (period == "7days") 7 else 30
    val bucket = if (count == 12) 2L * HOUR_MS else DAY_MS
    repeat(count) { index ->
      val bucketStart = if (count == 12) start + index * bucket else start + index * bucket
      val key = if (count == 12) index else index
      labels.pushString(if (count == 12) SimpleDateFormat("h a", Locale.getDefault()).format(Date(bucketStart)) else SimpleDateFormat(if (count == 7) "EEE" else "MMM d", Locale.getDefault()).format(Date(bucketStart)))
      values.pushInt(if (unlocks) aggregate.unlockBuckets[key] ?: 0 else (aggregate.timeBuckets[key] ?: 0L).let { if (count == 12) minutes(it) else minutes(it) })
    }
    return labels to values
  }

  private fun notificationTimeline(counts: Map<Long, Int>, start: Long, end: Long, period: String): Pair<WritableArray, WritableArray> {
    val labels = Arguments.createArray(); val values = Arguments.createArray(); val count = if (period == "today" || period == "yesterday") 12 else if (period == "7days") 7 else 30; val bucket = if (count == 12) 2L * HOUR_MS else DAY_MS
    repeat(count) { index -> val at = start + index * bucket; labels.pushString(if (count == 12) SimpleDateFormat("h a", Locale.getDefault()).format(Date(at)) else SimpleDateFormat(if (count == 7) "EEE" else "MMM d", Locale.getDefault()).format(Date(at))); values.pushInt(counts.filterKeys { it * HOUR_MS in at until (at + bucket) }.values.sum()) }
    return labels to values
  }

  private fun peakName(aggregate: UsageAggregate, period: String): String = aggregate.timeBuckets.maxByOrNull { it.value }?.key?.let { if (period == "today" || period == "yesterday") SimpleDateFormat("h a", Locale.getDefault()).format(Date(aggregate.startMs + it * 2L * HOUR_MS)) else "${it + 1}" } ?: "—"
  private fun appPeakWindow(aggregate: UsageAggregate, packageName: String) = aggregate.appHours[packageName]?.maxByOrNull { it.value }?.key?.let { when (it) { in 5..11 -> "Morning"; in 12..16 -> "Afternoon"; in 17..20 -> "Evening"; else -> "Night" } } ?: "—"
  private fun weeklyDailyValues(aggregate: UsageAggregate, packageName: String, notifications: Boolean): WritableArray = Arguments.createArray().also { array -> repeat(7) { array.pushInt(minutes(aggregate.appDaily[packageName]?.get(it) ?: 0L)) } }
  private fun weeklyNotificationValues(packageName: String): WritableArray = Arguments.createArray().also { array -> val end = System.currentTimeMillis(); val start = startOfDay(end) - 6L * DAY_MS; notificationStore.countByPackageAndDay(packageName, start, end).forEach(array::pushInt) }
  private fun mapToIntMap(values: Map<String, Int>) = Arguments.createMap().also { values.forEach { (key, value) -> it.putInt(key, value) } }

  private class AppInfo(val packageName: String, val name: String, val category: String, val iconBase64: String?)
  private class UsageAggregate(val startMs: Long, val endMs: Long) {
    val appMs = mutableMapOf<String, Long>(); val timeBuckets = mutableMapOf<Int, Long>(); val unlockBuckets = mutableMapOf<Int, Int>(); val appHours = mutableMapOf<String, MutableMap<Int, Long>>(); val appDaily = mutableMapOf<String, MutableMap<Int, Long>>(); var totalMs = 0L; var firstEventMs = 0L; var firstActivityMs = 0L; var lastActivityMs = 0L; var unlocks = 0; var sessions = 0; var sessionDurationMs = 0L
    fun add(packageName: String, opened: Long, closed: Long) { if (closed <= opened) return; val duration = closed - opened; appMs[packageName] = (appMs[packageName] ?: 0L) + duration; totalMs += duration; var cursor = opened; while (cursor < closed) { val next = minOf(closed, nextLocalDayBoundary(cursor)); val index = if (endMs - startMs <= 2L * DAY_MS) (((cursor - startMs) / (2L * HOUR_MS)).toInt()).coerceAtLeast(0) else ((cursor - startMs) / DAY_MS).toInt(); timeBuckets[index] = (timeBuckets[index] ?: 0L) + (next - cursor); val hour = Calendar.getInstance().apply { timeInMillis = cursor }.get(Calendar.HOUR_OF_DAY); appHours.getOrPut(packageName) { mutableMapOf() }[hour] = (appHours[packageName]?.get(hour) ?: 0L) + (next - cursor); val day = ((cursor - startOfDay(endMs) + 6L * DAY_MS) / DAY_MS).toInt(); if (day in 0..6) appDaily.getOrPut(packageName) { mutableMapOf() }[day] = (appDaily[packageName]?.get(day) ?: 0L) + (next - cursor); cursor = next } }
    var lastForegroundMs = 0L
    fun finishSessions() { sessionDurationMs = if (sessions == 0) 0 else totalMs / sessions }
  }

  companion object {
    private const val DAY_MS = 24L * 60L * 60L * 1000L
    private const val HOUR_MS = 60L * 60L * 1000L
    private fun startOfDay(timestamp: Long): Long = Calendar.getInstance().apply { timeInMillis = timestamp; set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
    private fun nextLocalDayBoundary(timestamp: Long): Long = Calendar.getInstance().apply { timeInMillis = timestamp; add(Calendar.DAY_OF_YEAR, 1); set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
  }
}
