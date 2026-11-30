package com.anonymous.agonpreview

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.inputmethod.InputMethodManager
import org.json.JSONObject
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

class FocusLockAccessibilityService : AccessibilityService() {
  private var lastBlockedPackage: String? = null
  private var lastBlockedElapsedMs = 0L
  @Volatile private var currentForegroundPackage: String? = null
  @Volatile private var currentForegroundSinceElapsed = 0L
  @Volatile private var currentForegroundBaseUsedMs = 0L
  @Volatile private var currentForegroundDateKey: String? = null
  @Volatile private var foregroundGeneration = 0L
  @Volatile private var pendingBlockingPackage: String? = null
  @Volatile private var visibleBlockingPackage: String? = null
  @Volatile private var failedPresentationPackage: String? = null
  @Volatile var usageLimitBlockingActive: Boolean = false
    private set
  @Volatile var blockingActivityLaunchFailed: Boolean = false
    private set

  @Volatile private var cachedRawSession: String? = null
  @Volatile private var cachedSession: JSONObject? = null
  @Volatile private var cachedStrategy: String = "block"
  @Volatile private var cachedPackages: Set<String> = emptySet()
  @Volatile private var cachedAllowedPackages: Set<String> = emptySet()
  @Volatile private var cachedRawLimits: String? = null
  @Volatile private var cachedLimits: Map<String, Int> = emptyMap()

  private val mainHandler = Handler(Looper.getMainLooper())
  private val usageScanExecutor = ThreadPoolExecutor(
    1,
    1,
    0L,
    TimeUnit.MILLISECONDS,
    LinkedBlockingQueue(),
  )
  private val limitCheckRunnable = Runnable {
    val pkg = currentForegroundPackage ?: return@Runnable
    evaluatePackage(pkg, isTimerTick = true, forceUsageRefresh = false)
  }

  private val prefsListener = SharedPreferences.OnSharedPreferenceChangeListener { prefs, key ->
    when (key) {
      FocusLockModule.SESSION_KEY -> reloadSessionCache(prefs.getString(FocusLockModule.SESSION_KEY, null))
      FocusLockUsageLimits.LIMITS_KEY,
      FocusLockUsageLimits.LIMITS_BY_USER_KEY,
      FocusLockProtectionSources.ACTIVE_USER_KEY -> reloadLimitsCache()
      FocusLockProtectionSources.MANUAL_KEY,
      FocusLockProtectionSources.SCHEDULES_KEY -> refreshLimitsAndRecheck()
    }
  }

  override fun onServiceConnected() {
    connectionState = "initializing"
    initializationError = null
    var prefs: SharedPreferences? = null
    try {
      val preferences = getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
      prefs = preferences
      preferences.registerOnSharedPreferenceChangeListener(prefsListener)
      syncCachesFromPrefs()
      instance = this
      connectionState = "connected"
      FocusLockModule.emitGlobal("onServiceStateChanged", serviceStatePayload(connectionState))
      Log.i(TAG, "Accessibility lifecycle=connected limitsCount=${cachedLimits.size}")
    } catch (error: Exception) {
      prefs?.let { preferences ->
        try {
          preferences.unregisterOnSharedPreferenceChangeListener(prefsListener)
        } catch (cleanupError: Exception) {
          Log.e(TAG, "Accessibility lifecycle=listener_cleanup_failed", cleanupError)
        }
      }
      if (instance === this) instance = null
      connectionState = "initialization_failed"
      initializationError = error.javaClass.simpleName
      FocusLockModule.emitGlobal("onServiceStateChanged", serviceStatePayload(connectionState, initializationError))
      Log.e(TAG, "Accessibility lifecycle=initialization_failed error=${error.javaClass.simpleName}", error)
    }
  }

  private fun syncCachesFromPrefs() {
    val prefs = getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
    reloadSessionCache(prefs.getString(FocusLockModule.SESSION_KEY, null))
    reloadLimitsCache()
  }

  private fun reloadLimitsCache() {
    val prefs = getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
    val userId = FocusLockProtectionSources.activeUserId(this)
    val cacheKey = "$userId:${prefs.getString(FocusLockUsageLimits.LIMITS_BY_USER_KEY, null)}:${prefs.getString(FocusLockUsageLimits.LIMITS_KEY, null)}"
    if (cacheKey == cachedRawLimits) return
    cachedRawLimits = cacheKey
    cachedLimits = FocusLockUsageLimits.getAppLimits(this, userId)
    Log.i(TAG, "Limits cache updated; configuredApps=${cachedLimits.size}")
  }

  private fun reloadSessionCache(raw: String?) {
    if (raw == cachedRawSession) return
    if (raw.isNullOrBlank()) {
      cachedRawSession = null
      cachedSession = null
      cachedStrategy = "block"
      cachedPackages = emptySet()
      cachedAllowedPackages = emptySet()
      return
    }
    try {
      val session = JSONObject(raw)
      if (session.optString("status") != "active") {
        cachedRawSession = raw
        cachedSession = null
        cachedStrategy = "block"
        cachedPackages = emptySet()
        cachedAllowedPackages = emptySet()
        return
      }
      val strategy = if (session.optString("strategy") == "allow") "allow" else "block"
      val packagesArray = session.optJSONArray("packageIds")
      val nextPackages = HashSet<String>(packagesArray?.length() ?: 0)
      if (packagesArray != null) {
        for (i in 0 until packagesArray.length()) {
          val id = packagesArray.optString(i)
          if (id.isNotEmpty()) nextPackages.add(id)
        }
      }
      val allowedArray = session.optJSONArray("allowedPackageIds")
      val nextAllowed = HashSet<String>(allowedArray?.length() ?: 0)
      if (allowedArray != null) {
        for (i in 0 until allowedArray.length()) {
          val id = allowedArray.optString(i)
          if (id.isNotEmpty()) nextAllowed.add(id)
        }
      }
      cachedRawSession = raw
      cachedSession = session
      cachedStrategy = strategy
      cachedPackages = nextPackages
      cachedAllowedPackages = nextAllowed
    } catch (error: Exception) {
      Log.w(TAG, "Corrupted session cache cleared: ${error.javaClass.simpleName}")
      cachedRawSession = null
      cachedSession = null
      cachedStrategy = "block"
      cachedPackages = emptySet()
      cachedAllowedPackages = emptySet()
    }
  }

  private fun isInputMethodPackage(packageId: String): Boolean {
    return runCatching {
      val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager ?: return false
      imm.enabledInputMethodList.any { it.packageName == packageId }
    }.getOrDefault(false)
  }

  private fun isHomeLauncherPackage(packageId: String): Boolean {
    if (packageId.startsWith("com.android.launcher") || packageId.startsWith("com.google.android.apps.nexuslauncher")) {
      return true
    }
    val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val resolvedHome = packageManager.resolveActivity(homeIntent, 0)?.activityInfo?.packageName
    return packageId == resolvedHome
  }

  private fun isSystemOrIgnoredPackage(packageId: String): Boolean {
    if (FocusLockModule.isCriticalPackageStatic(packageId)) return true
    if (packageId == "com.android.vending" || packageId == "com.google.android.packageinstaller" || packageId == "com.android.packageinstaller") {
      return false
    }
    return isHomeLauncherPackage(packageId)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (connectionState != "connected") return
    val packageId = event?.packageName?.toString() ?: return
    if (packageId == applicationContext.packageName) {
      if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
        lastBlockedPackage = null
        currentForegroundPackage = null
        currentForegroundBaseUsedMs = 0L
        currentForegroundDateKey = null
        foregroundGeneration += 1
        mainHandler.removeCallbacks(limitCheckRunnable)
      }
      return
    }
    if (isInputMethodPackage(packageId)) return

    if (isSystemOrIgnoredPackage(packageId)) {
      if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && isHomeLauncherPackage(packageId)) {
        lastBlockedPackage = null
        currentForegroundPackage = null
        currentForegroundBaseUsedMs = 0L
        foregroundGeneration += 1
        mainHandler.removeCallbacks(limitCheckRunnable)
      }
      return
    }

    val packageChanged = currentForegroundPackage != packageId
    if (packageChanged) {
      currentForegroundPackage = packageId
      currentForegroundSinceElapsed = SystemClock.elapsedRealtime()
      currentForegroundBaseUsedMs = FocusLockUsageLimits.getCachedPackageUsedMsToday(this, packageId)
      currentForegroundDateKey = FocusLockUsageLimits.todayDateKey()
      foregroundGeneration += 1
      if (failedPresentationPackage != packageId) failedPresentationPackage = null
      blockingActivityLaunchFailed = false
      usageLimitBlockingActive = false
      mainHandler.removeCallbacks(limitCheckRunnable)
      lastBlockedPackage = null
      Log.d(TAG, "Foreground package changed; usageMs=$currentForegroundBaseUsedMs")
    }

    evaluatePackage(packageId, isTimerTick = false, forceUsageRefresh = false)
    if (packageChanged) refreshUsageInBackground(packageId, foregroundGeneration, isTimerTick = false)
  }

  private fun refreshUsageInBackground(packageId: String, generation: Long, isTimerTick: Boolean) {
    usageScanExecutor.queue.clear()
    usageScanExecutor.execute {
      val usedMs = try {
        FocusLockUsageLimits.getPackageUsedMsToday(this, packageId, forceRefresh = true)
      } catch (error: Exception) {
        Log.w(TAG, "UsageEvents scan failed: ${error.javaClass.simpleName}")
        null
      }
      mainHandler.post {
        if (usedMs == null || instance !== this || currentForegroundPackage != packageId || foregroundGeneration != generation) {
          return@post
        }
        currentForegroundBaseUsedMs = usedMs
        evaluatePackage(packageId, isTimerTick = isTimerTick, forceUsageRefresh = false)
      }
    }
  }

  fun refreshLimitsAndRecheck() {
    mainHandler.post {
      syncCachesFromPrefs()
      val pkg = currentForegroundPackage ?: return@post
      lastBlockedPackage = null
      refreshUsageInBackground(pkg, foregroundGeneration, isTimerTick = false)
    }
  }

  fun recheckForegroundOnEmergencyExpiry() {
    lastBlockedPackage = null
    val pkg = currentForegroundPackage ?: return
    mainHandler.post {
      syncCachesFromPrefs()
      refreshUsageInBackground(pkg, foregroundGeneration, isTimerTick = true)
    }
  }

  private fun evaluatePackage(packageId: String, isTimerTick: Boolean, forceUsageRefresh: Boolean = false) {
    mainHandler.removeCallbacks(limitCheckRunnable)
    syncCachesFromPrefs()
    val nowMs = System.currentTimeMillis()
    val today = FocusLockUsageLimits.todayDateKey(nowMs)
    if (currentForegroundPackage == packageId && currentForegroundDateKey != today) {
      currentForegroundDateKey = today
      currentForegroundSinceElapsed = SystemClock.elapsedRealtime()
      currentForegroundBaseUsedMs = FocusLockUsageLimits.getCachedPackageUsedMsToday(this, packageId, nowMs)
      refreshUsageInBackground(packageId, foregroundGeneration, isTimerTick = true)
    }
    usageLimitBlockingActive = false
    val underEmergencyPass = FocusLockUsageLimits.isPackageUnderEmergencyPass(this, packageId, nowMs)
    val activeUserId = FocusLockProtectionSources.activeUserId(this)

    // Policy A: Active Focus Lock Study Session
    val activeSession = cachedSession?.takeIf { it.optString("userId") == activeUserId }
    if (activeSession != null) {
      if (FocusLockSessionTiming.isExpired(this, activeSession)) {
        val rawSnapshot = cachedRawSession
        val prefs = getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
        synchronized(FocusLockModule.sessionLock) {
          if (prefs.getString(FocusLockModule.SESSION_KEY, null) == rawSnapshot) {
            FocusLockSessionTiming.recordPendingCompletion(this, activeSession)
            prefs.edit().remove(FocusLockModule.SESSION_KEY).commit()
          }
        }
        reloadSessionCache(null)
      } else {
        val blockedBySession = if (cachedStrategy == "allow") {
          if (cachedAllowedPackages.isNotEmpty()) {
            !cachedAllowedPackages.contains(packageId)
          } else {
            cachedPackages.contains(packageId)
          }
        } else {
          cachedPackages.contains(packageId)
        }
        if (blockedBySession && !underEmergencyPass) {
          val usedMs = FocusLockUsageLimits.getCachedPackageUsedMsToday(this, packageId, nowMs)
          Log.i(TAG, "Blocking decision: decision=BLOCK reason=session emergency=$underEmergencyPass")
          launchIntervention(
            packageId = packageId,
            reason = "session",
            limitMins = 0,
            usedMs = usedMs,
            isTimerTick = isTimerTick,
          )
          return
        }
      }
    }

    // Independent manual and scheduled sources combine with the session source.
    if (!underEmergencyPass && FocusLockProtectionSources.isPackageBlockedByManual(this, packageId, activeUserId)) {
      launchIntervention(
        packageId = packageId,
        reason = "manual",
        limitMins = 0,
        usedMs = FocusLockUsageLimits.getCachedPackageUsedMsToday(this, packageId, nowMs),
        isTimerTick = isTimerTick,
      )
      return
    }
    if (!underEmergencyPass && FocusLockProtectionSources.isPackageBlockedBySchedule(this, packageId, activeUserId, nowMs)) {
      launchIntervention(
        packageId = packageId,
        reason = "scheduled",
        limitMins = 0,
        usedMs = FocusLockUsageLimits.getCachedPackageUsedMsToday(this, packageId, nowMs),
        isTimerTick = isTimerTick,
      )
      return
    }

    // Independent Per-App Daily Usage Limit
    val limitMins = cachedLimits[packageId] ?: 0
    if (limitMins <= 0) {
      usageLimitBlockingActive = false
      return
    }

    val suspended = FocusLockUsageLimits.isReminderSuspended(this, packageId, nowMs)
    if (suspended || underEmergencyPass) {
      if (isTimerTick || forceUsageRefresh) {
        Log.d(TAG, "Limit check skipped: pkg=$packageId limitMins=$limitMins suspended=$suspended emergency=$underEmergencyPass")
      }
      return
    }

    val queryUsedMs = FocusLockUsageLimits.getCachedPackageUsedMsToday(this, packageId, nowMs)
    val liveFloorMs = if (currentForegroundPackage == packageId && currentForegroundSinceElapsed > 0L) {
      val liveDelta = (SystemClock.elapsedRealtime() - currentForegroundSinceElapsed).coerceAtLeast(0L)
      currentForegroundBaseUsedMs + liveDelta
    } else {
      0L
    }
    val usedMs = maxOf(queryUsedMs, liveFloorMs)
    val limitMs = limitMins * 60_000L
    val limitExceeded = usedMs >= limitMs

    if (isTimerTick || forceUsageRefresh || limitExceeded) {
      Log.i(
        TAG,
        "Usage limit evaluation: usedMs=$usedMs limitMins=$limitMins exceeded=$limitExceeded suspended=$suspended emergency=$underEmergencyPass",
      )
    }

    if (limitExceeded) {
      usageLimitBlockingActive = true
      Log.i(TAG, "Blocking decision: decision=BLOCK reason=usage_limit usedMs=$usedMs limitMs=$limitMs")
      launchIntervention(
        packageId = packageId,
        reason = "usage_limit",
        limitMins = limitMins,
        usedMs = usedMs,
        isTimerTick = isTimerTick,
      )
      return
    }

    // Schedule an in-app timer recheck so crossing the limit triggers immediately without app switch.
    val remainingMs = (limitMs - usedMs).coerceIn(1000L, 15_000L)
    mainHandler.postDelayed(limitCheckRunnable, remainingMs)
  }

  private fun launchIntervention(
    packageId: String,
    reason: String,
    limitMins: Int,
    usedMs: Long,
    isTimerTick: Boolean,
  ) {
    val elapsedNow = SystemClock.elapsedRealtime()
    if (visibleBlockingPackage == packageId || pendingBlockingPackage == packageId || failedPresentationPackage == packageId) return
    if (!isTimerTick && lastBlockedPackage == packageId && elapsedNow - lastBlockedElapsedMs < BURST_DEBOUNCE_MS) {
      Log.d(TAG, "Blocking launch debounced; scheduling retry in ${BURST_DEBOUNCE_MS}ms")
      mainHandler.postDelayed(limitCheckRunnable, BURST_DEBOUNCE_MS)
      return
    }
    lastBlockedPackage = packageId
    lastBlockedElapsedMs = elapsedNow
    runCatching { FocusLockModule.recordBlockedAttemptGlobal(packageId) }
    val intent = Intent(this, FocusLockBlockingActivity::class.java)
      .addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_SINGLE_TOP or
          Intent.FLAG_ACTIVITY_NO_ANIMATION
      )
      .putExtra("packageId", packageId)
      .putExtra("reason", reason)
      .putExtra("limitMins", limitMins)
      .putExtra("usedMs", usedMs)
      .putExtra("usageDate", FocusLockUsageLimits.todayDateKey())
    pendingBlockingPackage = packageId
    requestBlockingActivity(intent, packageId, reason, attempt = 0)
  }

  private fun requestBlockingActivity(intent: Intent, packageId: String, reason: String, attempt: Int) {
    runCatching { startActivity(intent) }
      .onSuccess { Log.i(TAG, "BlockingActivity launch requested; reason=$reason attempt=${attempt + 1}") }
      .onFailure { error -> Log.w(TAG, "BlockingActivity launch request failed: ${error.javaClass.simpleName}") }

    mainHandler.postDelayed({
      if (visibleBlockingPackage == packageId || pendingBlockingPackage != packageId) return@postDelayed
      if (attempt == 0 && currentForegroundPackage == packageId) {
        Log.w(TAG, "BlockingActivity visibility was not acknowledged; retrying once.")
        requestBlockingActivity(intent, packageId, reason, attempt = 1)
      } else {
        Log.w(TAG, "BlockingActivity visibility was not acknowledged after retry.")
        pendingBlockingPackage = null
        failedPresentationPackage = packageId
        blockingActivityLaunchFailed = true
        if (currentForegroundPackage == packageId) {
          Log.w(TAG, "Returning to Home because the blocking screen could not be presented.")
          performGlobalAction(GLOBAL_ACTION_HOME)
        }
      }
    }, VISIBILITY_ACK_TIMEOUT_MS)
  }

  fun acknowledgeBlockingActivityVisible(packageId: String) {
    visibleBlockingPackage = packageId
    blockingActivityLaunchFailed = false
    if (pendingBlockingPackage == packageId) pendingBlockingPackage = null
  }

  fun acknowledgeBlockingActivityHidden(packageId: String) {
    if (visibleBlockingPackage == packageId) visibleBlockingPackage = null
  }

  override fun onInterrupt() {
    Log.w(TAG, "Accessibility lifecycle=interrupted")
  }

  override fun onUnbind(intent: Intent?): Boolean {
    if (instance === this) {
      instance = null
      if (connectionState != "initialization_failed") connectionState = "disconnected"
    }
    FocusLockModule.emitGlobal("onServiceStateChanged", serviceStatePayload(connectionState, initializationError))
    Log.i(TAG, "Accessibility lifecycle=unbind state=$connectionState")
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    mainHandler.removeCallbacks(limitCheckRunnable)
    usageScanExecutor.shutdownNow()
    try {
      getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
        .unregisterOnSharedPreferenceChangeListener(prefsListener)
    } catch (error: Exception) {
      Log.e(TAG, "Accessibility lifecycle=listener_cleanup_failed", error)
    }
    reloadSessionCache(null)
    if (instance === this) {
      instance = null
      if (connectionState != "initialization_failed") connectionState = "disconnected"
    }
    FocusLockModule.emitGlobal("onServiceStateChanged", serviceStatePayload(connectionState, initializationError))
    Log.i(TAG, "Accessibility lifecycle=destroy state=$connectionState")
    super.onDestroy()
  }

  companion object {
    private const val TAG = "StudySakhaFocusLock"
    const val BURST_DEBOUNCE_MS = 150L
    private const val VISIBILITY_ACK_TIMEOUT_MS = 900L
    @Volatile var instance: FocusLockAccessibilityService? = null
    @Volatile var connectionState: String = "disconnected"
      private set
    @Volatile var initializationError: String? = null
      private set

    private fun serviceStatePayload(state: String, errorType: String? = null) =
      com.facebook.react.bridge.Arguments.createMap().apply {
        putString("accessibilityServiceState", state)
        if (errorType != null) putString("accessibilityServiceError", errorType)
      }
  }
}
