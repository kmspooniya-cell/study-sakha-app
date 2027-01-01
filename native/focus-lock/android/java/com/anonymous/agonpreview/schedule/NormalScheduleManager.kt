package com.anonymous.agonpreview.schedule

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.anonymous.agonpreview.vpn.FocusInternetVpnService
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

data class NativeNormalSchedule(val start: Int, val end: Int, val days: Set<Int>, val enabled: Boolean)

object NormalScheduleManager {
  private const val PREFS = "study_sakha_normal_schedule_runtime"
  private const val KEY = "state_json"
  private const val REQUEST = 7821

  private fun state(context: Context): JSONObject? = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)?.let { runCatching { JSONObject(it) }.getOrNull() }
  fun saveStateJson(context: Context, json: String) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val previous = prefs.getString(KEY, null)
    if (previous == json) {
      return
    }
    prefs.edit().putString(KEY, json).apply()
    scheduleNextBoundaryAlarm(context)
  }
  fun endFocusProtection(context: Context, sessionId: String) {
    val root = state(context) ?: JSONObject()
    root.put("focusActive", false)
    root.remove("activeSessionId")
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, root.toString()).apply()
    applyBoundary(context, "FOCUS_SESSION_COMPLETE")
  }
  private fun schedules(context: Context): List<NativeNormalSchedule> { val arr = state(context)?.optJSONArray("schedules") ?: JSONArray(); return (0 until arr.length()).mapNotNull { i -> arr.optJSONObject(i)?.let { o -> NativeNormalSchedule(parse(o.optString("startTime")), parse(o.optString("endTime")), (0 until (o.optJSONArray("days")?.length() ?: 0)).mapNotNull { o.optJSONArray("days")?.optInt(it) }.toSet().ifEmpty { (0..6).toSet() }, o.optBoolean("enabled", false)) } } }
  fun hasEnabledSchedules(context: Context) = schedules(context).any { it.enabled && it.start != it.end }
  fun isNormalBlockingActiveNow(context: Context, nowMs: Long = System.currentTimeMillis()): Boolean { val enabled = schedules(context).filter { it.enabled && it.start != it.end }; if (enabled.isEmpty()) return true; val cal = Calendar.getInstance().apply { timeInMillis = nowMs }; val day = cal.get(Calendar.DAY_OF_WEEK) - 1; val previous = (day + 6) % 7; val minute = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE); return enabled.any { if (it.start < it.end) it.days.contains(day) && minute >= it.start && minute < it.end else (it.days.contains(day) && minute >= it.start) || (it.days.contains(previous) && minute < it.end) } }
  fun applyBoundary(context: Context, trigger: String = "SCHEDULE_BOUNDARY") {
    val root = state(context) ?: return
    val active = isNormalBlockingActiveNow(context)
    val normal = if (active) packages(root.optJSONArray("normalBlockedPackages")) else emptyList()
    val focus = if (root.optBoolean("focusActive")) packages(root.optJSONArray("focusBlockedPackages")) else emptyList()
    val packages = (normal + focus).filter { it != context.packageName }.distinct()
    val desiredEnabled = root.optBoolean("internetProtectionEnabled")
    val intent = Intent(context, FocusInternetVpnService::class.java).apply {
      action = if (desiredEnabled && packages.isNotEmpty()) FocusInternetVpnService.ACTION_START_OR_UPDATE else FocusInternetVpnService.ACTION_STOP
      putExtra(FocusInternetVpnService.EXTRA_REQUEST_ID, FocusInternetVpnService.nextRequestId())
      putExtra(FocusInternetVpnService.EXTRA_TRIGGER, trigger)
      putExtra(FocusInternetVpnService.EXTRA_SESSION_ID, root.optString("activeSessionId"))
      putStringArrayListExtra(FocusInternetVpnService.EXTRA_BLOCKED_PACKAGES, ArrayList(packages))
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && intent.action == FocusInternetVpnService.ACTION_START_OR_UPDATE) context.startForegroundService(intent) else context.startService(intent)
    scheduleNextBoundaryAlarm(context)
  }
  fun scheduleNextBoundaryAlarm(context: Context) { val manager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager; val intent = Intent(context, NormalScheduleAlarmReceiver::class.java); val pending = PendingIntent.getBroadcast(context, REQUEST, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE); val next = nextBoundary(schedules(context)); if (next == null) manager.cancel(pending) else try { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !manager.canScheduleExactAlarms()) manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pending) else manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pending) } catch (_: SecurityException) { manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pending) } }
  private fun packages(arr: JSONArray?): List<String> = (0 until (arr?.length() ?: 0)).mapNotNull { arr?.optString(it)?.takeIf(String::isNotBlank) }
  private fun parse(value: String): Int { val p = value.split(":"); return (p.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (p.getOrNull(1)?.toIntOrNull() ?: 0) }
  private fun nextBoundary(items: List<NativeNormalSchedule>): Long? { val enabled = items.filter { it.enabled && it.start != it.end }; if (enabled.isEmpty()) return null; val now = System.currentTimeMillis(); var earliest: Long? = null; for (offset in 0..8) { val base = Calendar.getInstance().apply { timeInMillis = now; set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0); add(Calendar.DAY_OF_YEAR, offset) }; val day = base.get(Calendar.DAY_OF_WEEK) - 1; for (item in enabled) if (item.days.contains(day)) listOf(item.start, if (item.start < item.end) item.end else 1440 + item.end).forEach { candidate -> val ts = base.timeInMillis + candidate * 60000L; if (ts > now && (earliest == null || ts < earliest!!)) earliest = ts }; }; return earliest }
}
