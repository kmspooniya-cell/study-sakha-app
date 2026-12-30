package com.anonymous.agonpreview

import com.anonymous.agonpreview.schedule.NormalScheduleManager
import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

object FocusLockProtectionSources {
  const val ACTIVE_USER_KEY = "protection_active_user_id"
  const val MANUAL_KEY = "protection_manual_source"
  const val SCHEDULES_KEY = "protection_scheduled_source"
  const val SCHEDULE_EVALUATION_KEY = "protection_schedule_last_evaluated_ms"
  const val TRUSTED_CONTROL_KEY = "protection_trusted_control_state"

  fun activeUserId(context: Context): String? =
    context.getSharedPreferences(FocusLockModule.PREFS, Context.MODE_PRIVATE)
      .getString(ACTIVE_USER_KEY, null)

  fun setActiveUser(context: Context, userId: String) {
    require(userId.isNotBlank()) { "Invalid active user" }
    val prefs = context.getSharedPreferences(FocusLockModule.PREFS, Context.MODE_PRIVATE)
    synchronized(FocusLockModule.sessionLock) {
      val existing = prefs.getString(FocusLockModule.SESSION_KEY, null)
        ?.let { runCatching { JSONObject(it) }.getOrNull() }
      if (existing != null && existing.optString("userId") != userId) {
        prefs.edit().remove(FocusLockModule.SESSION_KEY).commit()
        FocusLockAlarm.cancel(context)
      }
      prefs.edit().putString(ACTIVE_USER_KEY, userId).commit()
    }
    refreshScheduleBoundary(context)
  }

  fun isTrustedControlLocked(context: Context, userId: String?): Boolean {
    if (userId.isNullOrBlank()) return false
    val state = readSource(context, TRUSTED_CONTROL_KEY) ?: return false
    return state.optBoolean("locked", false) && state.optString("userId") == userId
  }

  fun setTrustedControlState(context: Context, state: JSONObject) {
    val userId = state.optString("userId")
    require(userId.isNotBlank() && userId == activeUserId(context)) { "Protection account changed; refresh and try again." }
    state.put("updatedAtMs", System.currentTimeMillis())
    context.getSharedPreferences(FocusLockModule.PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(TRUSTED_CONTROL_KEY, state.toString())
      .commit()
    FocusLockAccessibilityService.instance?.refreshLimitsAndRecheck()
  }

  fun setManual(context: Context, source: JSONObject) {
    val userId = source.optString("userId")
    require(userId.isNotBlank() && userId == activeUserId(context)) { "Protection account changed; refresh and try again." }
    if (isTrustedControlLocked(context, userId) && !source.optBoolean("trustedControlSync", false)) {
      throw IllegalStateException("Managed by Trusted Control — only your Controller can modify Focus Lock settings.")
    }
    if (source.optBoolean("enabled")) validateRule(source)
    source.put("updatedAtMs", System.currentTimeMillis())
    context.getSharedPreferences(FocusLockModule.PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(MANUAL_KEY, source.toString())
      .commit()
    FocusLockAccessibilityService.instance?.refreshLimitsAndRecheck()
  }

  fun setSchedules(context: Context, source: JSONObject) {
    val userId = source.optString("userId")
    require(userId.isNotBlank() && userId == activeUserId(context)) { "Protection account changed; refresh and try again." }
    if (isTrustedControlLocked(context, userId) && !source.optBoolean("trustedControlSync", false)) {
      throw IllegalStateException("Managed by Trusted Control — only your Controller can modify Focus Lock schedules.")
    }
    val schedules = source.optJSONArray("schedules") ?: JSONArray()
    if (source.optBoolean("enabled")) {
      for (index in 0 until schedules.length()) {
        val schedule = schedules.optJSONObject(index) ?: continue
        require(schedule.has("startTime") && schedule.has("endTime")) { "A schedule needs a start and end time." }
        validateRule(schedule, isSchedule = true)
      }
    }
    source.put("schedules", schedules)
    source.put("updatedAtMs", System.currentTimeMillis())
    context.getSharedPreferences(FocusLockModule.PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(SCHEDULES_KEY, source.toString())
      .commit()
    refreshScheduleBoundary(context)
    FocusLockAccessibilityService.instance?.refreshLimitsAndRecheck()
  }

  fun manualEnabled(context: Context, userId: String?): Boolean {
    if (userId.isNullOrBlank()) return false
    val source = readSource(context, MANUAL_KEY) ?: return false
    return source.optBoolean("enabled") && source.optString("userId") == userId &&
      ((source.optJSONArray("packageIds")?.length() ?: 0) > 0 ||
        (source.optJSONArray("allowedPackageIds")?.length() ?: 0) > 0)
  }

  fun scheduledEnabled(context: Context, userId: String?): Boolean {
    if (userId.isNullOrBlank()) return false
    val source = readSource(context, SCHEDULES_KEY) ?: return false
    return source.optBoolean("enabled") && source.optString("userId") == userId
  }

  fun scheduledActive(context: Context, userId: String?, nowMs: Long = System.currentTimeMillis()): Boolean {
    if (!scheduledEnabled(context, userId)) return false
    val source = readSource(context, SCHEDULES_KEY) ?: return false
    val schedules = source.optJSONArray("schedules") ?: return false
    for (index in 0 until schedules.length()) {
      val schedule = schedules.optJSONObject(index) ?: continue
      if (isScheduleActive(schedule, nowMs)) return true
    }
    return false
  }

  fun isPackageBlockedByManual(context: Context, packageId: String, userId: String?): Boolean {
    if (!manualEnabled(context, userId)) return false
    if (NormalScheduleManager.hasEnabledSchedules(context) && !NormalScheduleManager.isNormalBlockingActiveNow(context)) return false
    val source = readSource(context, MANUAL_KEY) ?: return false
    return isBlockedByRule(source, packageId)
  }

  fun isPackageBlockedBySchedule(context: Context, packageId: String, userId: String?, nowMs: Long): Boolean {
    if (!scheduledEnabled(context, userId)) return false
    val source = readSource(context, SCHEDULES_KEY) ?: return false
    val schedules = source.optJSONArray("schedules") ?: return false
    for (index in 0 until schedules.length()) {
      val schedule = schedules.optJSONObject(index) ?: continue
      if (isScheduleActive(schedule, nowMs) && isBlockedByRule(schedule, packageId)) return true
    }
    return false
  }

  fun refreshScheduleBoundary(context: Context) {
    val source = readSource(context, SCHEDULES_KEY)
    val enabled = source?.optBoolean("enabled") == true &&
      source.optString("userId") == activeUserId(context)
    val nextBoundary = if (enabled) nextBoundaryMs(source?.optJSONArray("schedules")) else null
    if (nextBoundary == null) {
      FocusLockAlarm.cancelScheduleBoundary(context)
    } else {
      FocusLockAlarm.scheduleScheduleBoundary(context, nextBoundary)
    }
  }

  private fun validateRule(rule: JSONObject, isSchedule: Boolean = false) {
    val strategy = rule.optString("strategy", "block")
    require(strategy == "block" || strategy == "allow") { "Invalid protection strategy." }
    val packages = if (strategy == "allow") {
      rule.optJSONArray("allowedPackageIds")?.takeIf { it.length() > 0 } ?: rule.optJSONArray("packageIds")
    } else {
      rule.optJSONArray("packageIds")
    }
    require(validPackages(packages)) {
      "Select at least one supported application."
    }
    if (isSchedule) {
      require(minutes(rule.optString("startTime")) != null) { "Invalid schedule start time." }
      require(minutes(rule.optString("endTime")) != null) { "Invalid schedule end time." }
      val date = rule.optString("rangeFrom").ifBlank { rule.optString("date") }
      require(parseDate(date) != null) { "Invalid schedule date." }
      val endDate = rule.optString("rangeUntil").ifBlank { rule.optString("repeatUntil") }
      if (endDate.isNotBlank()) {
        require(parseDate(endDate) != null && endDate >= date) { "Invalid schedule end date." }
      }
      require(rule.optString("recurrence", "none") in setOf("none", "daily", "weekly", "monthly", "yearly")) {
        "Invalid schedule recurrence."
      }
    }
  }

  private fun validPackages(packages: JSONArray?): Boolean =
    packages != null && packages.length() > 0 && (0 until packages.length()).all { index ->
      val packageId = packages.optString(index)
      packageId.matches(Regex("[A-Za-z0-9_]+(\\.[A-Za-z0-9_]+)+")) &&
        !FocusLockModule.isCriticalPackageStatic(packageId)
    }

  private fun isBlockedByRule(rule: JSONObject, packageId: String): Boolean {
    val strategy = rule.optString("strategy", "block")
    val packages = rule.optJSONArray("packageIds")
    val allowed = rule.optJSONArray("allowedPackageIds")
    return if (strategy == "allow") {
      val allowSet = allowed?.takeIf { it.length() > 0 } ?: packages
      allowSet != null && !containsPackage(allowSet, packageId)
    } else {
      containsPackage(packages, packageId)
    }
  }

  private fun containsPackage(packages: JSONArray?, packageId: String): Boolean {
    if (packages == null) return false
    for (index in 0 until packages.length()) {
      if (packages.optString(index) == packageId) return true
    }
    return false
  }

  private fun isScheduleActive(schedule: JSONObject, nowMs: Long): Boolean {
    val now = Calendar.getInstance().apply { timeInMillis = nowMs }
    for (offset in -1..1) {
      val occurrenceDate = (now.clone() as Calendar).apply {
        add(Calendar.DAY_OF_YEAR, offset)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      if (!occursOn(schedule, occurrenceDate)) continue
      val startMinute = minutes(schedule.optString("startTime")) ?: continue
      val endMinute = minutes(schedule.optString("endTime")) ?: continue
      val start = atMinute(occurrenceDate, startMinute)
      var end = atMinute(occurrenceDate, endMinute)
      if (end <= start) end = (occurrenceDate.clone() as Calendar).apply {
        add(Calendar.DAY_OF_YEAR, 1)
        set(Calendar.HOUR_OF_DAY, endMinute / 60)
        set(Calendar.MINUTE, endMinute % 60)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }.timeInMillis
      if (nowMs >= start && nowMs < end) return true
    }
    return false
  }

  private fun occursOn(schedule: JSONObject, target: Calendar): Boolean {
    val startString = schedule.optString("rangeFrom").ifBlank { schedule.optString("date") }
    val startDate = parseDate(startString) ?: return false
    val targetDate = dateKey(target)
    val startKey = dateKey(startDate)
    if (targetDate < startKey) return false
    val until = schedule.optString("repeatUntil").ifBlank { schedule.optString("rangeUntil") }
    if (until.isNotBlank() && targetDate > until) return false
    val recurrence = schedule.optString("recurrence", "none")
    if (recurrence == "none") {
      val from = schedule.optString("rangeFrom")
      val through = schedule.optString("rangeUntil")
      return if (from.isNotBlank() && through.isNotBlank()) targetDate in from..through else targetDate == startKey
    }
    return when (recurrence) {
      "daily" -> true
      "weekly" -> {
        val days = schedule.optJSONArray("repeatDays")
        if (days == null || days.length() == 0) {
          target.get(Calendar.DAY_OF_WEEK) == startDate.get(Calendar.DAY_OF_WEEK)
        } else {
          (0 until days.length()).any { days.optInt(it, -1) == target.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY }
        }
      }
      "monthly" -> {
        val lastDay = target.getActualMaximum(Calendar.DAY_OF_MONTH)
        target.get(Calendar.DAY_OF_MONTH) == minOf(startDate.get(Calendar.DAY_OF_MONTH), lastDay)
      }
      "yearly" -> target.get(Calendar.MONTH) == startDate.get(Calendar.MONTH) &&
        target.get(Calendar.DAY_OF_MONTH) == startDate.get(Calendar.DAY_OF_MONTH)
      else -> false
    }
  }

  private fun nextBoundaryMs(schedules: JSONArray?): Long? {
    if (schedules == null || schedules.length() == 0) return null
    val now = Calendar.getInstance()
    val nowMs = now.timeInMillis
    val today = (now.clone() as Calendar).apply {
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
    var closest: Long? = null
    for (index in 0 until schedules.length()) {
      val schedule = schedules.optJSONObject(index) ?: continue
      val scheduleStart = parseDate(schedule.optString("rangeFrom").ifBlank { schedule.optString("date") }) ?: continue
      val recurrence = schedule.optString("recurrence", "none")
      val firstDate = if (scheduleStart.after(today)) scheduleStart else (today.clone() as Calendar).apply {
        add(Calendar.DAY_OF_YEAR, -1)
      }
      val searchDays = when (recurrence) {
        "daily" -> 2
        "weekly" -> 8
        "monthly" -> 32
        "yearly" -> 367
        else -> 2
      }
      for (offset in 0..searchDays) {
        val date = (firstDate.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, offset) }
        if (!occursOn(schedule, date)) continue
        val startMinute = minutes(schedule.optString("startTime")) ?: continue
        val endMinute = minutes(schedule.optString("endTime")) ?: continue
        val start = atMinute(date, startMinute)
        var end = atMinute(date, endMinute)
        if (end <= start) end = (date.clone() as Calendar).apply {
          add(Calendar.DAY_OF_YEAR, 1)
          set(Calendar.HOUR_OF_DAY, endMinute / 60)
          set(Calendar.MINUTE, endMinute % 60)
          set(Calendar.SECOND, 0)
          set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        for (boundary in listOf(start, end)) {
          if (boundary > nowMs && (closest == null || boundary < closest)) closest = boundary
        }
      }
    }
    return closest
  }

  private fun atMinute(date: Calendar, minute: Int): Long =
    (date.clone() as Calendar).apply {
      set(Calendar.HOUR_OF_DAY, minute / 60)
      set(Calendar.MINUTE, minute % 60)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis

  private fun minutes(value: String): Int? {
    val match = Regex("^(\\d{1,2}):(\\d{2})$").matchEntire(value) ?: return null
    val hour = match.groupValues[1].toIntOrNull() ?: return null
    val minute = match.groupValues[2].toIntOrNull() ?: return null
    if (hour !in 0..23 || minute !in 0..59) return null
    return hour * 60 + minute
  }

  private fun parseDate(value: String): Calendar? {
    if (value.isBlank()) return null
    return runCatching {
      val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { isLenient = false }
      val parsed = formatter.parse(value) ?: return null
      Calendar.getInstance().apply { time = parsed }
    }.getOrNull()
  }

  private fun dateKey(calendar: Calendar): String =
    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(calendar.timeInMillis))

  private fun readSource(context: Context, key: String): JSONObject? {
    val raw = context.getSharedPreferences(FocusLockModule.PREFS, Context.MODE_PRIVATE).getString(key, null)
      ?: return null
    return try {
      JSONObject(raw)
    } catch (error: Exception) {
      Log.e("StudySakhaFocusLock", "Invalid persisted protection source ignored: $key", error)
      null
    }
  }
}
