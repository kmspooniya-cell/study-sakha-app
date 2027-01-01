package com.anonymous.agonpreview

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.Build
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.WindowManager
import android.widget.TextView
import android.view.accessibility.AccessibilityEvent
import android.view.inputmethod.InputMethodManager
import android.net.Uri
import android.animation.ValueAnimator
import android.view.animation.DecelerateInterpolator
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
  private var pickerTransitionPackage: String? = null
  private var pickerOriginPackage: String? = null
  private var pickerGraceUntilElapsed = 0L
  private var pendingDeparturePackage: String? = null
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
  private var returnTabView: TextView? = null
  private var returnTabParams: WindowManager.LayoutParams? = null
  private var returnTabWindowManager: WindowManager? = null
  private var returnTabStartX = 0f
  private var returnTabStartY = 0f
  private var returnTabInitialX = 0
  private var returnTabInitialY = 0
  private var returnTabDragged = false
  private var returnOverlayUnavailable = false

  private val mainHandler = Handler(Looper.getMainLooper())
  private val screenStateReceiver = FocusLockScreenStateReceiver()
  private var screenStateReceiverRegistered = false
  private val usageScanExecutor = ThreadPoolExecutor(
    1,
    1,
    0L,
    TimeUnit.MILLISECONDS,
    LinkedBlockingQueue(),
  )
  private val limitCheckRunnable = Runnable {
    if (pickerOriginPackage != null) return@Runnable
    val pkg = currentForegroundPackage ?: return@Runnable
    evaluatePackage(pkg, isTimerTick = true, forceUsageRefresh = false)
  }
  private val departureRedirectRunnable = Runnable {
    val packageId = pendingDeparturePackage ?: return@Runnable
    pendingDeparturePackage = null
    if (
      currentForegroundPackage == packageId &&
      isAllowlistSessionActive() &&
      packageId != applicationContext.packageName
    ) {
      evaluatePackage(packageId, isTimerTick = false, forceUsageRefresh = false)
    }
  }

  private val prefsListener = SharedPreferences.OnSharedPreferenceChangeListener { prefs, key ->
    when (key) {
      FocusLockModule.SESSION_KEY -> {
        reloadSessionCache(prefs.getString(FocusLockModule.SESSION_KEY, null))
        if (!isAllowlistSessionActive()) cancelPendingDepartureRedirect()
        updateReturnButtonOverlay()
      }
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
      registerScreenStateReceiver()
      val preferences = getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
      prefs = preferences
      preferences.registerOnSharedPreferenceChangeListener(prefsListener)
      syncCachesFromPrefs()
      instance = this
      connectionState = "connected"
      FocusLockModule.emitGlobal("onServiceStateChanged", serviceStatePayload(connectionState))
      Log.i(TAG, "Accessibility lifecycle=connected limitsCount=${cachedLimits.size}")
    } catch (error: Exception) {
      unregisterScreenStateReceiver()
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

  private fun registerScreenStateReceiver() {
    if (screenStateReceiverRegistered) return
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_ON)
      addAction(Intent.ACTION_SCREEN_OFF)
    }
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        registerReceiver(screenStateReceiver, filter, RECEIVER_EXPORTED)
      } else {
        @Suppress("DEPRECATION")
        registerReceiver(screenStateReceiver, filter)
      }
      screenStateReceiverRegistered = true
      Log.i(TAG, "screen_state_receiver=registered source=ACCESSIBILITY_SERVICE")
    } catch (error: Exception) {
      Log.w(TAG, "screen_state_receiver=registration_failed error=${error.javaClass.simpleName}")
    }
  }

  private fun unregisterScreenStateReceiver() {
    if (!screenStateReceiverRegistered) return
    screenStateReceiverRegistered = false
    runCatching { unregisterReceiver(screenStateReceiver) }
      .onFailure { error -> Log.w(TAG, "screen_state_receiver=unregister_failed error=${error.javaClass.simpleName}") }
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
    if (
      packageId.startsWith("com.android.launcher") ||
      packageId.startsWith("com.google.android.apps.nexuslauncher")
    ) {
      return true
    }
    val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val resolvedHome = runCatching {
      packageManager.resolveActivity(homeIntent, 0)?.activityInfo?.packageName
    }.getOrNull()
    if (resolvedHome != null && resolvedHome != "android" && packageId == resolvedHome) {
      return true
    }
    return runCatching {
      packageManager.queryIntentActivities(homeIntent, 0)
        .any { it.activityInfo?.packageName == packageId }
    }.getOrDefault(false)
  }

  private fun isSystemOrIgnoredPackage(packageId: String): Boolean {
    if (isHomeLauncherPackage(packageId) && isAllowlistSessionActive()) return false
    if (FocusLockModule.isCriticalPackageStatic(packageId)) return true
    if (packageId == "com.android.vending" || packageId == "com.google.android.packageinstaller" || packageId == "com.android.packageinstaller") {
      return false
    }
    return isHomeLauncherPackage(packageId)
  }

  private fun isPickerActivity(packageId: String, className: String?): Boolean {
    val activity = className?.trim().orEmpty()
    if (activity.isEmpty()) return false
    return when (packageId) {
      "com.android.documentsui", "com.google.android.documentsui" ->
        activity.endsWith(".picker.PickActivity") || activity.endsWith(".picker.DocumentsActivity")
      "com.android.providers.media", "com.google.android.providers.media.module" ->
        activity.endsWith("PhotoPickerActivity")
      "com.android.intentresolver", "com.google.android.intentresolver" ->
        activity.endsWith("ChooserActivity") || activity.endsWith("ResolverActivity")
      else -> false
    }
  }

  private fun clearPickerTransition() {
    pickerTransitionPackage = null
    pickerOriginPackage = null
    pickerGraceUntilElapsed = 0L
  }

  private fun isRecentsActivity(packageId: String, className: String?): Boolean {
    if (packageId != "com.android.systemui") return false
    val activity = className?.trim().orEmpty()
    return activity.contains("Recents", ignoreCase = true) ||
      activity.contains("Overview", ignoreCase = true) ||
      activity.contains("Quickstep", ignoreCase = true)
  }

  private fun cancelPendingDepartureRedirect() {
    pendingDeparturePackage = null
    mainHandler.removeCallbacks(departureRedirectRunnable)
  }

  private fun scheduleDepartureRedirect(packageId: String) {
    if (pendingDeparturePackage == packageId) return
    cancelPendingDepartureRedirect()
    pendingDeparturePackage = packageId
    currentForegroundPackage = packageId
    currentForegroundSinceElapsed = 0L
    currentForegroundBaseUsedMs = 0L
    currentForegroundDateKey = null
    foregroundGeneration += 1
    mainHandler.removeCallbacks(limitCheckRunnable)
    removeReturnButtonOverlay()
    mainHandler.postDelayed(departureRedirectRunnable, DEPARTURE_GRACE_MS)
  }

  private fun shouldPreservePickerTransition(packageId: String, className: String?): Boolean {
    val now = SystemClock.elapsedRealtime()
    val origin = pickerOriginPackage
    val activePicker = pickerTransitionPackage
    if (origin != null && packageId == origin) {
      clearPickerTransition()
      currentForegroundSinceElapsed = now
      currentForegroundBaseUsedMs = maxOf(
        currentForegroundBaseUsedMs,
        FocusLockUsageLimits.getCachedPackageUsedMsToday(this, origin),
      )
      currentForegroundDateKey = FocusLockUsageLimits.todayDateKey()
      foregroundGeneration += 1
      mainHandler.removeCallbacks(limitCheckRunnable)
      refreshUsageInBackground(origin, foregroundGeneration, isTimerTick = false)
      return false
    }
    if (origin != null && packageId == activePicker) return true
    if (
      origin != null &&
      now <= pickerGraceUntilElapsed &&
      isPickerActivity(packageId, className)
    ) {
      pickerTransitionPackage = packageId
      pickerGraceUntilElapsed = now + PICKER_TRANSITION_GRACE_MS
      return true
    }

    clearPickerTransition()
    val foreground = currentForegroundPackage ?: return false
    if (!isAllowlistSessionActive() || !cachedAllowedPackages.contains(foreground)) return false
    if (!isPickerActivity(packageId, className)) return false
    if (currentForegroundSinceElapsed > 0L) {
      currentForegroundBaseUsedMs += (now - currentForegroundSinceElapsed).coerceAtLeast(0L)
    }
    currentForegroundSinceElapsed = 0L
    mainHandler.removeCallbacks(limitCheckRunnable)
    pickerOriginPackage = foreground
    pickerTransitionPackage = packageId
    pickerGraceUntilElapsed = now + PICKER_TRANSITION_GRACE_MS
    return true
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (connectionState != "connected") return
    val packageId = event?.packageName?.toString() ?: return
    if (shouldPreservePickerTransition(packageId, event.className?.toString())) {
      removeReturnButtonOverlay()
      return
    }
    if (packageId == applicationContext.packageName) {
      if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
        cancelPendingDepartureRedirect()
        removeReturnButtonOverlay()
        lastBlockedPackage = null
        currentForegroundPackage = null
        currentForegroundBaseUsedMs = 0L
        currentForegroundDateKey = null
        foregroundGeneration += 1
        mainHandler.removeCallbacks(limitCheckRunnable)
      }
      return
    }
    if (
      pendingDeparturePackage != null &&
      event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
      FocusLockModule.isCriticalPackageStatic(packageId) &&
      packageId != "com.android.systemui" &&
      !isHomeLauncherPackage(packageId)
    ) {
      cancelPendingDepartureRedirect()
    }
    if (
      event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
      isAllowlistSessionActive() &&
      (isHomeLauncherPackage(packageId) || isRecentsActivity(packageId, event.className?.toString()))
    ) {
      scheduleDepartureRedirect(packageId)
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
      updateReturnButtonOverlay()
      return
    }

    cancelPendingDepartureRedirect()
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
    updateReturnButtonOverlay()
    if (packageChanged) refreshUsageInBackground(packageId, foregroundGeneration, isTimerTick = false)
  }

  private fun isAllowlistSessionActive(): Boolean {
    val session = cachedSession ?: return false
    val activeUserId = FocusLockProtectionSources.activeUserId(this)
    return cachedStrategy == "allow" &&
      session.optString("status") == "active" &&
      session.optString("userId") == activeUserId &&
      !FocusLockSessionTiming.isExpired(this, session)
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
          !cachedAllowedPackages.contains(packageId)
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
        if (cachedStrategy == "allow" && !blockedBySession) {
          // Focus Allowlist is the primary permission gate while a Focus Session is active:
          // explicitly allowed apps stay accessible even if blocked in Normal Mode.
          usageLimitBlockingActive = false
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
    if (reason == "session" && isAllowlistSessionActive()) {
      redirectToStudySakha(packageId, elapsedNow)
      return
    }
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

  private fun buildRestrictionIntent(
    blockedPackageId: String? = null,
    blockedAppName: String? = null,
    attemptId: String? = null,
  ): Intent? {
    val uriBuilder = Uri.parse("studysakha://focus/lock").buildUpon()
      .appendQueryParameter("showRestriction", "true")
    if (!attemptId.isNullOrBlank()) {
      uriBuilder.appendQueryParameter("attemptId", attemptId)
    }
    if (!blockedPackageId.isNullOrBlank()) {
      uriBuilder.appendQueryParameter("blockedPackageId", blockedPackageId)
    }
    if (!blockedAppName.isNullOrBlank()) {
      uriBuilder.appendQueryParameter("blockedAppName", blockedAppName)
    }
    val uri = uriBuilder.build()
    val viewIntent = Intent(Intent.ACTION_VIEW, uri).apply {
      setPackage(applicationContext.packageName)
      addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
          Intent.FLAG_ACTIVITY_SINGLE_TOP
      )
    }
    if (viewIntent.resolveActivity(packageManager) != null) return viewIntent
    val fallback = packageManager.getLaunchIntentForPackage(applicationContext.packageName) ?: return null
    fallback.action = Intent.ACTION_VIEW
    fallback.data = uri
    fallback.addFlags(
      Intent.FLAG_ACTIVITY_NEW_TASK or
        Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
        Intent.FLAG_ACTIVITY_SINGLE_TOP
    )
    return fallback
  }

  private fun redirectToStudySakha(packageId: String, elapsedNow: Long) {
    if (lastBlockedPackage == packageId && elapsedNow - lastBlockedElapsedMs < BURST_DEBOUNCE_MS) return
    lastBlockedPackage = packageId
    lastBlockedElapsedMs = elapsedNow
    val appName = when {
      packageId == "com.android.systemui" -> "Recent apps"
      isHomeLauncherPackage(packageId) -> "Home screen"
      else -> runCatching {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(packageId, 0)).toString()
      }.getOrDefault(packageId)
    }
    FocusLockModule.recordBlockedAttemptGlobal(packageId)
    val attemptId = "redirect-${packageId}-${elapsedNow}"
    FocusLockModule.emitGlobal("onAppRedirected", com.facebook.react.bridge.Arguments.createMap().apply {
      putString("packageId", packageId)
      putString("appName", appName)
      putString("attemptId", attemptId)
    })
    val intent = buildRestrictionIntent(packageId, appName, attemptId)
    if (intent == null) {
      Log.e(TAG, "Study Sakha launch intent is unavailable during Focus Timer redirect.")
      return
    }
    runCatching { startActivity(intent) }
      .onFailure { error -> Log.e(TAG, "Study Sakha could not be brought forward after a Focus Timer redirect.", error) }
  }

  fun updateReturnButtonOverlay(forceRetry: Boolean = false) {
    mainHandler.post {
      if (forceRetry) returnOverlayUnavailable = false
      val prefs = getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
      val packageId = currentForegroundPackage
      val shouldShow = prefs.getBoolean(FocusLockModule.RETURN_BUTTON_ENABLED_KEY, true) &&
        isAllowlistSessionActive() &&
        packageId != null &&
        cachedAllowedPackages.contains(packageId)
      if (!shouldShow) {
        removeReturnButtonOverlay()
        return@post
      }
      if (returnTabView != null) {
        cancelReturnNotification()
        positionReturnButtonOverlay()
        return@post
      }
      if (returnOverlayUnavailable) {
        showReturnNotification()
        return@post
      }
      attachReturnButtonOverlay(prefs)
    }
  }

  private fun attachReturnButtonOverlay(prefs: SharedPreferences) {
    val windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
    val darkMode = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
      android.content.res.Configuration.UI_MODE_NIGHT_YES
    val view = TextView(this).apply {
      textSize = 13f
      gravity = Gravity.CENTER
      setPadding(dp(13), 0, dp(13), 0)
      elevation = dp(8).toFloat()
      isClickable = true
      contentDescription = "Return to Study Sakha"
    }
    val initialSide = prefs.getString(FocusLockModule.RETURN_BUTTON_SIDE_KEY, "right") ?: "right"
    styleReturnButtonEdge(view, initialSide, darkMode)
    val params = WindowManager.LayoutParams(
      dp(92),
      dp(50),
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.LEFT
    }
    returnTabView = view
    returnTabParams = params
    returnTabWindowManager = windowManager
    view.setOnClickListener { returnToStudySakha() }
    val screenWidth = resources.displayMetrics.widthPixels
    val screenHeight = resources.displayMetrics.heightPixels
    val side = prefs.getString(FocusLockModule.RETURN_BUTTON_SIDE_KEY, "right") ?: "right"
    val yPercent = prefs.getInt(FocusLockModule.RETURN_BUTTON_Y_PERCENT_KEY, 50).coerceIn(5, 95)
    params.x = if (side == "left") 0 else (screenWidth - dp(92)).coerceAtLeast(0)
    params.y = (yPercent * (screenHeight - dp(50)) / 100).coerceAtLeast(0)
    view.setOnTouchListener { _, event ->
      when (event.action) {
        MotionEvent.ACTION_DOWN -> {
          returnTabDragged = false
          returnTabStartX = event.rawX
          returnTabStartY = event.rawY
          returnTabInitialX = params.x
          returnTabInitialY = params.y
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = event.rawX - returnTabStartX
          val dy = event.rawY - returnTabStartY
          if (kotlin.math.abs(dx) > dp(5) || kotlin.math.abs(dy) > dp(5)) returnTabDragged = true
          if (returnTabDragged) {
            val screenWidth = resources.displayMetrics.widthPixels
            val screenHeight = resources.displayMetrics.heightPixels
            params.x = (returnTabInitialX + dx.toInt()).coerceIn(0, (screenWidth - view.width).coerceAtLeast(0))
            params.y = (returnTabInitialY + dy.toInt()).coerceIn(0, (screenHeight - view.height).coerceAtLeast(0))
            runCatching { windowManager.updateViewLayout(view, params) }
          }
          true
        }
        MotionEvent.ACTION_UP -> {
          if (returnTabDragged) {
            val screenWidth = resources.displayMetrics.widthPixels
            val screenHeight = resources.displayMetrics.heightPixels
            val centerX = params.x + view.width / 2
            val side = if (centerX < screenWidth / 2) "left" else "right"
            styleReturnButtonEdge(view, side, darkMode)
            val yPercent = if (screenHeight <= view.height) 50 else {
              ((params.y.toFloat() / (screenHeight - view.height)) * 100).toInt().coerceIn(5, 95)
            }
            prefs.edit()
              .putString(FocusLockModule.RETURN_BUTTON_SIDE_KEY, side)
              .putInt(FocusLockModule.RETURN_BUTTON_Y_PERCENT_KEY, yPercent)
              .apply()
            val targetX = if (side == "left") 0 else (screenWidth - view.width).coerceAtLeast(0)
            params.y = (yPercent * (screenHeight - view.height) / 100).coerceAtLeast(0)
            ValueAnimator.ofInt(params.x, targetX).apply {
              duration = 180L
              interpolator = DecelerateInterpolator()
              addUpdateListener { animation ->
                params.x = animation.animatedValue as Int
                runCatching { windowManager.updateViewLayout(view, params) }
              }
              start()
            }
          } else {
            view.performClick()
          }
          true
        }
        else -> true
      }
    }
    try {
      windowManager.addView(view, params)
      returnOverlayUnavailable = false
      cancelReturnNotification()
    } catch (error: Exception) {
      returnOverlayUnavailable = true
      returnTabView = null
      returnTabParams = null
      returnTabWindowManager = null
      Log.e(TAG, "Accessibility return button could not be attached.", error)
      showReturnNotification()
    }
  }

  private fun positionReturnButtonOverlay() {
    val view = returnTabView ?: return
    val params = returnTabParams ?: return
    val prefs = getSharedPreferences(FocusLockModule.PREFS, MODE_PRIVATE)
    val width = resources.displayMetrics.widthPixels
    val height = resources.displayMetrics.heightPixels
    val side = prefs.getString(FocusLockModule.RETURN_BUTTON_SIDE_KEY, "right") ?: "right"
    val yPercent = prefs.getInt(FocusLockModule.RETURN_BUTTON_Y_PERCENT_KEY, 50).coerceIn(5, 95)
    params.x = if (side == "left") 0 else (width - dp(92)).coerceAtLeast(0)
    params.y = (yPercent * (height - dp(50)) / 100).coerceAtLeast(0)
    runCatching {
      if (view.isAttachedToWindow) returnTabWindowManager?.updateViewLayout(view, params)
    }.onFailure { error -> Log.e(TAG, "Accessibility return button position could not be applied.", error) }
  }

  private fun styleReturnButtonEdge(view: TextView, side: String, darkMode: Boolean) {
    val round = dp(18).toFloat()
    view.text = if (side == "left") "▶ Back  •••" else "•••  ▶ Back"
    view.setTextColor(if (darkMode) Color.BLACK else Color.WHITE)
    view.background = GradientDrawable().apply {
      setColor(if (darkMode) Color.WHITE else Color.rgb(22, 27, 38))
      cornerRadii = if (side == "left") {
        floatArrayOf(0f, 0f, round, round, round, round, 0f, 0f)
      } else {
        floatArrayOf(round, round, 0f, 0f, 0f, 0f, round, round)
      }
    }
  }

  private fun removeReturnButtonOverlay() {
    returnTabView?.let { view ->
      runCatching { returnTabWindowManager?.removeView(view) }
        .onFailure { error -> Log.w(TAG, "Accessibility return button cleanup failed.", error) }
    }
    returnTabView = null
    returnTabParams = null
    returnTabWindowManager = null
    cancelReturnNotification()
  }

  private fun showReturnNotification() {
    try {
      val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        manager.createNotificationChannel(
          NotificationChannel(RETURN_CHANNEL_ID, "Focus Timer return", NotificationManager.IMPORTANCE_LOW)
        )
      }
      val intent = buildRestrictionIntent() ?: return
      val immutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
      val pendingIntent = PendingIntent.getActivity(
        this,
        RETURN_NOTIFICATION_ID,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or immutable,
      )
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(this, RETURN_CHANNEL_ID)
      } else {
        Notification.Builder(this)
      }
      manager.notify(
        RETURN_NOTIFICATION_ID,
        builder
          .setSmallIcon(android.R.drawable.ic_media_play)
          .setContentTitle("Focus Timer is active")
          .setContentText("Tap to return to Study Sakha")
          .setContentIntent(pendingIntent)
          .setOngoing(true)
          .build(),
      )
    } catch (error: Exception) {
      Log.e(TAG, "Focus Timer return notification fallback could not be shown.", error)
    }
  }

  private fun cancelReturnNotification() {
    runCatching {
      (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).cancel(RETURN_NOTIFICATION_ID)
    }.onFailure { error -> Log.w(TAG, "Focus Timer return notification could not be removed.", error) }
  }

  private fun returnToStudySakha() {
    val intent = buildRestrictionIntent() ?: return
    runCatching { startActivity(intent) }
      .onFailure { error -> Log.e(TAG, "Study Sakha could not be returned to from the accessibility tab.", error) }
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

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
    clearPickerTransition()
    cancelPendingDepartureRedirect()
    Log.w(TAG, "Accessibility lifecycle=interrupted")
  }

  override fun onUnbind(intent: Intent?): Boolean {
    unregisterScreenStateReceiver()
    clearPickerTransition()
    cancelPendingDepartureRedirect()
    removeReturnButtonOverlay()
    if (instance === this) {
      instance = null
      if (connectionState != "initialization_failed") connectionState = "disconnected"
    }
    FocusLockModule.emitGlobal("onServiceStateChanged", serviceStatePayload(connectionState, initializationError))
    Log.i(TAG, "Accessibility lifecycle=unbind state=$connectionState")
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    unregisterScreenStateReceiver()
    clearPickerTransition()
    cancelPendingDepartureRedirect()
    removeReturnButtonOverlay()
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
    private const val RETURN_NOTIFICATION_ID = 4207
    private const val RETURN_CHANNEL_ID = "focus_timer_return"
    const val BURST_DEBOUNCE_MS = 150L
    private const val VISIBILITY_ACK_TIMEOUT_MS = 900L
    private const val PICKER_TRANSITION_GRACE_MS = 30_000L
    private const val DEPARTURE_GRACE_MS = 1_500L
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
