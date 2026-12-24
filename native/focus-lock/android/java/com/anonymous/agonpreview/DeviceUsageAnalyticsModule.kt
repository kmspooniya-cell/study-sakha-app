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
import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.Future
import kotlin.math.roundToInt

class DeviceUsageAnalyticsModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private val executor = Executors.newFixedThreadPool(4)
  private val packageManager get() = reactContext.packageManager
  private val notificationStore by lazy { DeviceUsageAnalyticsNotificationStore(reactContext) }
  private val iconCache = ConcurrentHashMap<String, String>()
  private val appMetaCache = ConcurrentHashMap<String, CachedAppMeta>()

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
    val nowMs = System.currentTimeMillis()
    val currentWindow = periodWindow(period, false, nowMs)
    val previousWindow = periodWindow(period, true, nowMs)
    val weeklyStartMs = startOfDayOffset(nowMs, -6)
    val excludedPackages = excludedPackages()

    val current: UsageAggregate
    val previous: UsageAggregate
    val weekly: UsageAggregate

    when (period) {
      "today", "yesterday" -> {
        current = UsageAggregate(currentWindow.first, currentWindow.second)
        previous = UsageAggregate(previousWindow.first, previousWindow.second)
        weekly = UsageAggregate(weeklyStartMs, nowMs)
        aggregateMulti(weeklyStartMs, nowMs, excludedPackages, listOf(current, previous, weekly))
      }
      "7days" -> {
        current = UsageAggregate(currentWindow.first, currentWindow.second)
        weekly = current
        val prevFuture: Future<UsageAggregate> = executor.submit(Callable {
          UsageAggregate(previousWindow.first, previousWindow.second).also {
            aggregateMulti(previousWindow.first, previousWindow.second, excludedPackages, listOf(it))
          }
        })
        aggregateMulti(currentWindow.first, currentWindow.second, excludedPackages, listOf(current))
        previous = prevFuture.get()
      }
      else -> {
        current = UsageAggregate(currentWindow.first, currentWindow.second)
        weekly = UsageAggregate(weeklyStartMs, nowMs)
        val prevFuture: Future<UsageAggregate> = executor.submit(Callable {
          UsageAggregate(previousWindow.first, previousWindow.second).also {
            aggregateMulti(previousWindow.first, previousWindow.second, excludedPackages, listOf(it))
          }
        })
        aggregateMulti(currentWindow.first, currentWindow.second, excludedPackages, listOf(current, weekly))
        previous = prevFuture.get()
      }
    }

    val (currentNotif, currentHourNotif) = notificationStore.queryPackageAndHourCounts(currentWindow.first, currentWindow.second)
    val previousNotif = notificationStore.countByPackage(previousWindow.first, previousWindow.second)
    val weeklyNotifByPkg = notificationStore.countAllPackagesByDay(weeklyStartMs, nowMs)
    val apps = buildAppInfoList(excludedPackages, current.appMs.keys)
    val periodDays = if (period == "today" || period == "yesterday") 1 else if (period == "7days") 7 else 30
    val snapshot = Arguments.createMap()
    snapshot.putBoolean("isHistoryPartial", period == "30days" && current.firstEventMs > 0L && current.firstEventMs > currentWindow.first + 24L * HOUR_MS)
    snapshot.putMap("current", periodMap(period, currentWindow.first, currentWindow.second, current, previous, apps, currentNotif, currentHourNotif, weeklyNotifByPkg, periodDays, weekly))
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
    weeklyNotifByPkg: Map<String, IntArray>,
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
      val appMins = minutes(current.appMs[app.packageName] ?: 0L)
      val appNotifs = notificationCounts[app.packageName] ?: 0
      val appPrevMins = minutes(previous.appMs[app.packageName] ?: 0L)
      val icon = app.iconBase64 ?: if (appMins > 0 || appNotifs > 0 || appPrevMins > 0) {
        app.appInfo?.let { iconAsBase64(it) }
      } else {
        null
      }
      val stats = Arguments.createMap().apply {
        putString("id", app.packageName)
        putString("name", app.name)
        putString("category", app.category)
        putBoolean("restrictedInFocus", false)
        putString("peakWindow", appPeakWindow(weekly, app.packageName))
        putArray("weeklyMins", weeklyDailyValues(weekly, app.packageName, false))
        putArray("weeklyNotifs", Arguments.createArray().also { arr ->
          val counts = weeklyNotifByPkg[app.packageName]
          if (counts != null) counts.forEach(arr::pushInt) else repeat(7) { arr.pushInt(0) }
        })
        putString("iconBase64", icon ?: "")
        putInt("mins", appMins)
        putInt("notifs", appNotifs)
        putInt("prevMins", appPrevMins)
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

  private fun aggregateMulti(
    startMs: Long,
    endMs: Long,
    excludedPackages: Set<String>,
    targets: List<UsageAggregate>,
  ) {
    val manager = reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    if (endMs <= startMs || targets.isEmpty()) return
    // Look back before startMs so sessions that began prior to midnight (or window start)
    // and remained active into the window are accounted for starting at startMs.
    val lookbackStartMs = (startMs - EVENT_LOOKBACK_MS).coerceAtLeast(0L)
    val events = manager.queryEvents(lookbackStartMs, endMs) ?: return
    val activeStart = HashMap<String, Long>()
    val activeActivities = HashMap<String, HashMap<String, Int>>()
    val toClose = ArrayList<String>()

    fun closePackage(pkg: String, atMs: Long) {
      activeActivities.remove(pkg)
      val opened = activeStart.remove(pkg) ?: return
      for (i in targets.indices) {
        val agg = targets[i]
        val startMs = agg.startMs
        val clampedStart = maxOf(opened, startMs)
        val clampedEnd = minOf(atMs, agg.endMs)
        if (clampedEnd > clampedStart) {
          agg.add(pkg, clampedStart, clampedEnd)
          agg.lastActivityMs = maxOf(agg.lastActivityMs, clampedEnd)
          if (opened < startMs) {
            if (agg.firstEventMs == 0L) agg.firstEventMs = clampedStart
            agg.firstActivityMs = if (agg.firstActivityMs == 0L) clampedStart else minOf(agg.firstActivityMs, clampedStart)
            if (agg.sessions == 0) agg.sessions = 1
            agg.lastForegroundMs = maxOf(agg.lastForegroundMs, clampedEnd)
          }
        }
      }
    }

    fun closeAll(atMs: Long) {
      if (activeStart.isEmpty()) return
      toClose.clear()
      toClose.addAll(activeStart.keys)
      for (i in toClose.indices) {
        closePackage(toClose[i], atMs)
      }
      activeActivities.clear()
    }

    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val packageName = event.packageName ?: continue
      val rawTimestamp = event.timeStamp
      if (rawTimestamp > endMs) break
      val timestamp = rawTimestamp.coerceAtMost(endMs)
      val className = event.className ?: ""

      when (event.eventType) {
        UsageEvents.Event.ACTIVITY_RESUMED, UsageEvents.Event.MOVE_TO_FOREGROUND -> {
          if (excludedPackages.contains(packageName)) {
            closeAll(timestamp)
            continue
          }
          if (activeStart.isNotEmpty()) {
            toClose.clear()
            for (key in activeStart.keys) {
              if (key != packageName) toClose.add(key)
            }
            for (i in toClose.indices) {
              closePackage(toClose[i], timestamp)
            }
          }
          val classes = activeActivities.getOrPut(packageName) { HashMap() }
          classes[className] = (classes[className] ?: 0) + 1
          if (!activeStart.containsKey(packageName)) {
            activeStart[packageName] = timestamp
          }
          for (i in targets.indices) {
            val agg = targets[i]
            if (timestamp >= agg.startMs && timestamp <= agg.endMs) {
              if (agg.firstEventMs == 0L) agg.firstEventMs = timestamp
              if (agg.lastForegroundMs == 0L || timestamp - agg.lastForegroundMs > 2L * 60L * 1000L) {
                agg.sessions++
              }
              agg.lastForegroundMs = timestamp
              agg.firstActivityMs = if (agg.firstActivityMs == 0L) timestamp else minOf(agg.firstActivityMs, timestamp)
              agg.lastActivityMs = maxOf(agg.lastActivityMs, timestamp)
            }
          }
        }
        UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.MOVE_TO_BACKGROUND -> {
          val classes = activeActivities[packageName]
          if (classes != null) {
            val nextCount = (classes[className] ?: 0) - 1
            if (nextCount > 0) {
              classes[className] = nextCount
            } else {
              classes.remove(className)
              if (classes.isEmpty()) closePackage(packageName, timestamp)
            }
          } else if (activeStart.containsKey(packageName)) {
            closePackage(packageName, timestamp)
          }
        }
        // ACTIVITY_STOPPED is emitted for a previous activity often after the next activity
        // in the same package has already resumed; closing on PAUSED/SCREEN_NON_INTERACTIVE avoids
        // prematurely terminating active sessions during in-app navigation.
        UsageEvents.Event.SCREEN_NON_INTERACTIVE,
        UsageEvents.Event.KEYGUARD_SHOWN,
        UsageEvents.Event.DEVICE_SHUTDOWN -> {
          closeAll(timestamp)
          for (i in targets.indices) {
            val agg = targets[i]
            if (timestamp >= agg.startMs && timestamp <= agg.endMs) {
              agg.lastForegroundMs = 0L
            }
          }
        }
        UsageEvents.Event.KEYGUARD_HIDDEN -> {
          for (i in targets.indices) {
            val agg = targets[i]
            if (timestamp >= agg.startMs && timestamp <= agg.endMs) {
              agg.unlocks++
              agg.recordUnlock(timestamp)
            }
          }
        }
      }
    }
    closeAll(endMs)
    for (i in targets.indices) {
      val agg = targets[i]
      if (agg.endMs - agg.startMs >= 6L * DAY_MS && (agg.firstEventMs == 0L || agg.firstEventMs > agg.startMs + DAY_MS)) {
        val fillEnd = if (agg.firstEventMs > 0L) minOf(agg.endMs, startOfDay(agg.firstEventMs)) else agg.endMs
        if (fillEnd > agg.startMs) {
          fillHistoricalUsage(agg, agg.startMs, fillEnd, excludedPackages)
        }
      }
      agg.finishSessions()
    }
  }

  private fun fillHistoricalUsage(aggregate: UsageAggregate, startMs: Long, endMs: Long, excludedPackages: Set<String>) {
    val manager = reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startMs, endMs).orEmpty().forEach { stat ->
      if (stat.packageName in excludedPackages || stat.totalTimeInForeground <= 0L) return@forEach
      if (stat.lastTimeStamp <= startMs || stat.firstTimeStamp >= endMs) return@forEach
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

  private fun excludedPackages(): Set<String> {
    val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val homePackages = runCatching {
      packageManager.queryIntentActivities(homeIntent, PackageManager.MATCH_ALL)
        .mapNotNull { it.activityInfo?.packageName }
    }.getOrDefault(emptyList())
    return NOISE_PACKAGES + homePackages
  }

  private fun buildAppInfoList(excludedPackages: Set<String>, usedPackages: Set<String>): List<AppInfo> {
    val appInfosByPkg = linkedMapOf<String, ApplicationInfo>()
    val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    packageManager.queryIntentActivities(launcherIntent, PackageManager.MATCH_ALL)
      .map { it.activityInfo.applicationInfo }
      .forEach { info ->
        if (info.packageName !in excludedPackages && !appInfosByPkg.containsKey(info.packageName)) {
          appInfosByPkg[info.packageName] = info
        }
      }

    val results = mutableListOf<AppInfo>()
    appInfosByPkg.values.forEach { info ->
      val meta = resolveAppMeta(info)
      val cachedIcon = iconCache[info.packageName] ?: if (info.packageName in usedPackages) iconAsBase64(info) else null
      results.add(AppInfo(info.packageName, meta.name, meta.category, cachedIcon, info))
    }

    // Ensure any eligible package with recorded foreground usage (e.g. Dialer/InCallUI or
    // apps without CATEGORY_LAUNCHER) is also represented so app-level usage reconciles with total.
    usedPackages.forEach { pkg ->
      if (pkg in excludedPackages || appInfosByPkg.containsKey(pkg)) return@forEach
      val info = runCatching { packageManager.getApplicationInfo(pkg, 0) }.getOrNull()
      if (info != null) {
        val meta = resolveAppMeta(info)
        results.add(AppInfo(pkg, meta.name, meta.category, iconAsBase64(info), info))
      } else {
        results.add(AppInfo(pkg, pkg, "Other", null, null))
      }
    }

    return results.sortedBy { it.name.lowercase(Locale.getDefault()) }
  }

  private fun resolveAppMeta(info: ApplicationInfo): CachedAppMeta {
    appMetaCache[info.packageName]?.let { return it }
    val label = packageManager.getApplicationLabel(info).toString()
    val meta = CachedAppMeta(label, classify(info, label))
    appMetaCache[info.packageName] = meta
    return meta
  }

  private fun classify(info: ApplicationInfo, label: String): String {
    val pkg = info.packageName.lowercase(Locale.getDefault())
    val lbl = label.lowercase(Locale.getDefault())
    val text = "$pkg $lbl"

    if (info.packageName == reactContext.packageName || listOf(
        "unacademy", "physicswallah", "com.physicswallah", "allen", "testbook",
        "adda247", "byju", "khanacademy", "anki", "duolingo", "coursera", "udemy",
        "scholar", "wikipedia", "vedantu", "toppr", "embibe", "oliveboard",
        "gradeup", "quizlet", "brainscape", "brilliant", "doubtnut", "studyiq",
        "drishti", "nextias", "visionias"
      ).any { text.contains(it) }) {
      return "Education"
    }

    val isGameFlag = (info.flags and ApplicationInfo.FLAG_IS_GAME) != 0 ||
      (Build.VERSION.SDK_INT >= 26 && info.category == ApplicationInfo.CATEGORY_GAME)
    if (isGameFlag || listOf(
        "bgmi", "pubg", "freefire", "garena", "supercell", "clashofclans",
        "clashroyale", "codm", "roblox", "minecraft", "dream11", "ludo"
      ).any { text.contains(it) }) {
      return "Games"
    }

    if ((Build.VERSION.SDK_INT >= 26 && info.category == ApplicationInfo.CATEGORY_SOCIAL) || listOf(
        "instagram", "facebook", "snapchat", "twitter", "com.twitter", "reddit",
        "threads", "linkedin", "pinterest", "tumblr", "quora", "sharechat", "moj", "josh", "tiktok"
      ).any { text.contains(it) }) {
      return "Social"
    }

    if ((Build.VERSION.SDK_INT >= 26 && (info.category == ApplicationInfo.CATEGORY_VIDEO || info.category == ApplicationInfo.CATEGORY_AUDIO)) || listOf(
        "youtube", "netflix", "primevideo", "hotstar", "disney", "jiocinema",
        "sonyliv", "zee5", "spotify", "jiosaavn", "saavn", "gaana", "wynk",
        "mxplayer", "vlc", "twitch"
      ).any { text.contains(it) }) {
      return "Entertainment"
    }

    if (listOf(
        "whatsapp", "telegram", "signal", "messenger", "gmail", "outlook",
        "yahoo.mail", "zoom", "teams", "tachyon", "slack", "discord", "skype",
        "dialer", "incallui", "contacts", "messaging", "truecaller", "com.android.mms"
      ).any { text.contains(it) }) {
      return "Communication"
    }

    if (listOf(
        "gpay", "paisa", "phonepe", "paytm", "bhim", "cred", "zerodha", "kite",
        "groww", "upstox", "sbi", "hdfc", "icici", "axis", "kotak", "paypal",
        "razorpay", "yono", "imobile", "bharatpe"
      ).any { text.contains(it) }) {
      return "Finance"
    }

    if (listOf(
        "strava", "myfitnesspal", "calm", "headspace", "cult.fit", "healthifyme",
        "aarogya", "practo", "1mg", "pharmeasy", "fitness", "health"
      ).any { text.contains(it) }) {
      return "Health"
    }

    if ((Build.VERSION.SDK_INT >= 26 && info.category == ApplicationInfo.CATEGORY_PRODUCTIVITY) || listOf(
        "chatgpt", "openai", "gemini", "claude", "notion", "obsidian", "chrome",
        "firefox", "opera", "brave", "edge", "docs", "sheets", "slides", "drive",
        "acrobat", "camscanner", "microsoft.office", "office", "forest", "todoist",
        "ticktick", "evernote", "keep", "calendar", "trello", "asana"
      ).any { text.contains(it) }) {
      return "Productivity"
    }

    if ((Build.VERSION.SDK_INT >= 26 && (info.category == ApplicationInfo.CATEGORY_NEWS || info.category == ApplicationInfo.CATEGORY_MAPS)) || listOf(
        "amazon", "flipkart", "myntra", "meesho", "ajio", "zomato", "swiggy",
        "uber", "ola", "rapido", "makemytrip", "irctc", "bookmyshow", "inshorts",
        "dailyhunt", "kindle", "maps"
      ).any { text.contains(it) }) {
      return "Lifestyle"
    }

    if (listOf(
        "authenticator", "1password", "bitwarden", "vpn", "termux", "github",
        "speedtest", "shareit", "scanner", "compass", "flashlight"
      ).any { text.contains(it) }) {
      return "Tools"
    }

    if ((Build.VERSION.SDK_INT >= 26 && (info.category == ApplicationInfo.CATEGORY_IMAGE || info.category == ApplicationInfo.CATEGORY_ACCESSIBILITY)) || listOf(
        "calculator", "clock", "alarm", "camera", "gallery", "photos", "files",
        "filemanager", "settings", "recorder", "weather", "vending"
      ).any { text.contains(it) }) {
      return "Utilities"
    }

    return "Other"
  }

  private fun iconAsBase64(info: ApplicationInfo): String? {
    iconCache[info.packageName]?.let { return it }
    val encoded = runCatching {
      val drawable = packageManager.getApplicationIcon(info)
      val rawWidth = drawable.intrinsicWidth.coerceAtLeast(1)
      val rawHeight = drawable.intrinsicHeight.coerceAtLeast(1)
      val scale = minOf(1f, MAX_ICON_SIZE_PX.toFloat() / maxOf(rawWidth, rawHeight))
      val width = (rawWidth * scale).roundToInt().coerceAtLeast(1)
      val height = (rawHeight * scale).roundToInt().coerceAtLeast(1)
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      drawable.setBounds(0, 0, width, height)
      drawable.draw(Canvas(bitmap))
      val output = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 85, output)
      "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    }.getOrNull()
    if (encoded != null) iconCache[info.packageName] = encoded
    return encoded
  }

  private fun periodWindow(period: String, previous: Boolean, nowMs: Long = System.currentTimeMillis()): Pair<Long, Long> {
    val days = when (period) {
      "today", "yesterday" -> 1
      "7days" -> 7
      else -> 30
    }
    val currentOffsetDays = when (period) {
      "today" -> 0
      "yesterday" -> 1
      "7days" -> 6
      else -> 29
    }
    val calendar = Calendar.getInstance().apply {
      timeInMillis = nowMs
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
      add(Calendar.DAY_OF_YEAR, -(currentOffsetDays + if (previous) days else 0))
    }
    val start = calendar.timeInMillis
    if (!previous && period != "yesterday") {
      return start to nowMs
    }
    calendar.add(Calendar.DAY_OF_YEAR, days)
    return start to calendar.timeInMillis
  }

  private fun minutes(ms: Long) = (ms / 60000.0).roundToInt()
  private fun signed(value: Int) = if (value >= 0) "+$value" else value.toString()
  private fun formatDuration(ms: Long) = "${ms / 60000}m ${((ms % 60000) / 1000).toString().padStart(2, '0')}s"
  private fun formatActivityTime(ms: Long, period: String): String = if (ms == 0L) "—" else SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date(ms))
  private fun dateRange(start: Long, end: Long, period: String): String {
    if (period == "today" || period == "yesterday") {
      return SimpleDateFormat("EEE, MMM d, yyyy", Locale.getDefault()).format(Date(start))
    }
    val endDisplayMs = maxOf(start, end - 1L)
    val startCal = Calendar.getInstance().apply { timeInMillis = start }
    val endCal = Calendar.getInstance().apply { timeInMillis = endDisplayMs }
    val startPattern = if (startCal.get(Calendar.YEAR) != endCal.get(Calendar.YEAR)) "MMM d, yyyy" else "MMM d"
    return SimpleDateFormat(startPattern, Locale.getDefault()).format(Date(start)) +
      " – " +
      SimpleDateFormat("MMM d, yyyy", Locale.getDefault()).format(Date(endDisplayMs))
  }

  private fun timeline(aggregate: UsageAggregate, start: Long, end: Long, period: String, unlocks: Boolean = false): Pair<WritableArray, WritableArray> {
    val labels = Arguments.createArray(); val values = Arguments.createArray()
    val count = if (period == "today" || period == "yesterday") 12 else if (period == "7days") 7 else 30
    val isHourly = count == 12
    val formatter = SimpleDateFormat(if (isHourly) "h a" else if (count == 7) "EEE" else "MMM d", Locale.getDefault())
    val cal = Calendar.getInstance()
    repeat(count) { index ->
      cal.timeInMillis = start
      if (isHourly) cal.add(Calendar.HOUR_OF_DAY, index * 2) else cal.add(Calendar.DAY_OF_YEAR, index)
      labels.pushString(formatter.format(cal.time))
      values.pushInt(if (unlocks) aggregate.unlockBuckets[index] ?: 0 else minutes(aggregate.timeBuckets[index] ?: 0L))
    }
    return labels to values
  }

  private fun notificationTimeline(counts: Map<Long, Int>, start: Long, end: Long, period: String): Pair<WritableArray, WritableArray> {
    val labels = Arguments.createArray(); val values = Arguments.createArray()
    val count = if (period == "today" || period == "yesterday") 12 else if (period == "7days") 7 else 30
    val isHourly = count == 12
    val formatter = SimpleDateFormat(if (isHourly) "h a" else if (count == 7) "EEE" else "MMM d", Locale.getDefault())
    val cal = Calendar.getInstance()
    repeat(count) { index ->
      cal.timeInMillis = start
      if (isHourly) cal.add(Calendar.HOUR_OF_DAY, index * 2) else cal.add(Calendar.DAY_OF_YEAR, index)
      val bucketStartMs = cal.timeInMillis
      labels.pushString(formatter.format(cal.time))
      if (isHourly) cal.add(Calendar.HOUR_OF_DAY, 2) else cal.add(Calendar.DAY_OF_YEAR, 1)
      val bucketEndMs = cal.timeInMillis
      var sum = 0
      val startHour = bucketStartMs / HOUR_MS
      val endHour = bucketEndMs / HOUR_MS
      var h = startHour
      while (h < endHour) {
        sum += counts[h] ?: 0
        h++
      }
      values.pushInt(sum)
    }
    return labels to values
  }

  private fun peakName(aggregate: UsageAggregate, period: String): String = aggregate.timeBuckets.maxByOrNull { it.value }?.key?.let { if (period == "today" || period == "yesterday") SimpleDateFormat("h a", Locale.getDefault()).format(Date(aggregate.startMs + it * 2L * HOUR_MS)) else "${it + 1}" } ?: "—"
  private fun appPeakWindow(aggregate: UsageAggregate, packageName: String) = aggregate.appHours[packageName]?.maxByOrNull { it.value }?.key?.let { when (it) { in 5..11 -> "Morning"; in 12..16 -> "Afternoon"; in 17..20 -> "Evening"; else -> "Night" } } ?: "—"
  private fun weeklyDailyValues(aggregate: UsageAggregate, packageName: String, notifications: Boolean): WritableArray = Arguments.createArray().also { array -> repeat(7) { array.pushInt(minutes(aggregate.appDaily[packageName]?.get(it) ?: 0L)) } }
  private fun mapToIntMap(values: Map<String, Int>) = Arguments.createMap().also { values.forEach { (key, value) -> it.putInt(key, value) } }

  private class CachedAppMeta(val name: String, val category: String)
  private class AppInfo(val packageName: String, val name: String, val category: String, val iconBase64: String?, val appInfo: ApplicationInfo?)
  private class UsageAggregate(val startMs: Long, val endMs: Long) {
    val appMs = mutableMapOf<String, Long>(); val timeBuckets = mutableMapOf<Int, Long>(); val unlockBuckets = mutableMapOf<Int, Int>(); val appHours = mutableMapOf<String, MutableMap<Int, Long>>(); val appDaily = mutableMapOf<String, MutableMap<Int, Long>>(); var totalMs = 0L; var firstEventMs = 0L; var firstActivityMs = 0L; var lastActivityMs = 0L; var unlocks = 0; var sessions = 0; var sessionDurationMs = 0L
    private val workCal = Calendar.getInstance()
    private val dayCal = Calendar.getInstance()
    private val startDayStartMs = startOfDayFast(startMs)
    private val endDayStartMs = startOfDayFast(endMs)
    private val isHourlyPeriod = endMs - startMs <= 2L * DAY_MS

    private fun startOfDayFast(timestamp: Long): Long {
      dayCal.timeInMillis = timestamp
      dayCal.set(Calendar.HOUR_OF_DAY, 0)
      dayCal.set(Calendar.MINUTE, 0)
      dayCal.set(Calendar.SECOND, 0)
      dayCal.set(Calendar.MILLISECOND, 0)
      return dayCal.timeInMillis
    }

    private fun nextHourBoundary(timestamp: Long): Long {
      workCal.timeInMillis = timestamp
      workCal.add(Calendar.HOUR_OF_DAY, 1)
      workCal.set(Calendar.MINUTE, 0)
      workCal.set(Calendar.SECOND, 0)
      workCal.set(Calendar.MILLISECOND, 0)
      return workCal.timeInMillis
    }

    fun recordUnlock(timestamp: Long) {
      val bucket = if (isHourlyPeriod) {
        workCal.timeInMillis = timestamp
        (workCal.get(Calendar.HOUR_OF_DAY) / 2).coerceIn(0, 11)
      } else {
        ((startOfDayFast(timestamp) - startDayStartMs).toDouble() / DAY_MS).roundToInt().coerceAtLeast(0)
      }
      unlockBuckets[bucket] = (unlockBuckets[bucket] ?: 0) + 1
    }

    fun add(packageName: String, opened: Long, closed: Long) {
      if (closed <= opened) return
      val duration = closed - opened
      appMs[packageName] = (appMs[packageName] ?: 0L) + duration
      totalMs += duration
      var cursor = opened
      while (cursor < closed) {
        val next = minOf(closed, nextHourBoundary(cursor))
        val slice = next - cursor
        workCal.timeInMillis = cursor
        val hour = workCal.get(Calendar.HOUR_OF_DAY)
        val index = if (isHourlyPeriod) {
          (hour / 2).coerceIn(0, 11)
        } else {
          ((startOfDayFast(cursor) - startDayStartMs).toDouble() / DAY_MS).roundToInt().coerceAtLeast(0)
        }
        timeBuckets[index] = (timeBuckets[index] ?: 0L) + slice
        appHours.getOrPut(packageName) { mutableMapOf() }[hour] = (appHours[packageName]?.get(hour) ?: 0L) + slice
        val day = ((startOfDayFast(cursor) - endDayStartMs).toDouble() / DAY_MS).roundToInt() + 6
        if (day in 0..6) appDaily.getOrPut(packageName) { mutableMapOf() }[day] = (appDaily[packageName]?.get(day) ?: 0L) + slice
        cursor = next
      }
    }
    var lastForegroundMs = 0L
    fun finishSessions() { sessionDurationMs = if (sessions == 0) 0 else totalMs / sessions }
  }

  companion object {
    private const val DAY_MS = 24L * 60L * 60L * 1000L
    private const val HOUR_MS = 60L * 60L * 1000L
    private const val EVENT_LOOKBACK_MS = 12L * HOUR_MS
    private const val MAX_ICON_SIZE_PX = 64
    private val NOISE_PACKAGES = setOf(
      "android",
      "com.android.systemui",
      "com.google.android.permissioncontroller",
      "com.android.permissioncontroller",
      "com.android.packageinstaller",
      "com.google.android.packageinstaller",
    )
    private fun startOfDay(timestamp: Long): Long = Calendar.getInstance().apply { timeInMillis = timestamp; set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
    private fun startOfDayOffset(timestamp: Long, daysOffset: Int): Long = Calendar.getInstance().apply {
      timeInMillis = timestamp
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
      add(Calendar.DAY_OF_YEAR, daysOffset)
    }.timeInMillis
  }
}
