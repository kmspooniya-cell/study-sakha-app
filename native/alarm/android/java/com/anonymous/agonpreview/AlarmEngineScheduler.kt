package com.anonymous.agonpreview

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

object AlarmEngineScheduler {
  const val PREFS = "study_sakha_alarm_engine"
  const val SCHEDULES_KEY = "alarm_snapshot"
  const val PENDING_KEY = "pending_alarm"
  const val PENDING_ACTION_KEY = "pending_alarm_action"
  const val SNOOZE_KEY = "pending_snoozes"
  const val ACTION_FIRE = "com.anonymous.agonpreview.STUDY_SAKHA_ALARM_FIRE"
  const val ACTION_SNOOZE = "com.anonymous.agonpreview.STUDY_SAKHA_ALARM_SNOOZE"
  const val ACTION_DISMISS_NOTIFICATION = "com.anonymous.agonpreview.STUDY_SAKHA_ALARM_DISMISS_NOTIFICATION"
  const val ACTION_SNOOZE_NOTIFICATION = "com.anonymous.agonpreview.STUDY_SAKHA_ALARM_SNOOZE_NOTIFICATION"
  const val EXTRA_ALARM_ID = "alarmId"
  const val EXTRA_TITLE = "title"
  const val EXTRA_SOUND_ID = "soundId"
  const val EXTRA_SOUND_URI = "soundUri"
  const val EXTRA_VOLUME = "volume"
  const val EXTRA_GRADUAL_VOLUME = "gradualVolume"
  const val EXTRA_VIBRATION = "vibration"
  const val EXTRA_VIBRATION_PATTERN = "vibrationPattern"
  const val EXTRA_SNOOZE_ENABLED = "snoozeEnabled"
  const val EXTRA_SNOOZE_DURATION = "snoozeDuration"
  const val EXTRA_ANTI_SNOOZE = "antiSnooze"
  const val EXTRA_HEAVY_SLEEPER = "heavySleeper"
  const val EXTRA_MISSION_BEFORE_SNOOZE = "missionBeforeSnooze"

  fun sync(context: Context, snapshot: String) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val previous = runCatching { JSONObject(preferences.getString(SCHEDULES_KEY, "{}") ?: "{}") }.getOrNull()
    val next = runCatching { JSONObject(snapshot) }.getOrNull()
    val activeNextIds = buildSet {
      val nextAlarms = next?.optJSONArray("alarms")
      if (nextAlarms != null) {
        for (index in 0 until nextAlarms.length()) {
          val item = nextAlarms.optJSONObject(index) ?: continue
          if (item.optBoolean("enabled", false) && !item.optBoolean("skippedOnce", false)) {
            item.optString("id").takeIf { it.isNotBlank() }?.let(::add)
          }
        }
      }
    }
    val prevAlarms = previous?.optJSONArray("alarms")
    if (prevAlarms != null) {
      for (index in 0 until prevAlarms.length()) {
        val id = prevAlarms.optJSONObject(index)?.optString("id")?.takeIf { it.isNotBlank() } ?: continue
        // Preserve pending snooze alarms while updating/rescheduling enabled alarms.
        if (id in activeNextIds) cancelFire(context, id) else cancelAlarm(context, id)
      }
    }
    preferences.edit().putString(SCHEDULES_KEY, snapshot).apply()
    scheduleSnapshot(context, next)
  }

  fun rescheduleStored(context: Context) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val snapshot = runCatching { JSONObject(preferences.getString(SCHEDULES_KEY, "{}") ?: "{}") }.getOrNull()
    val alarms = snapshot?.optJSONArray("alarms")
    if (alarms != null) {
      for (index in 0 until alarms.length()) {
        val id = alarms.optJSONObject(index)?.optString("id")?.takeIf { it.isNotBlank() } ?: continue
        cancelFire(context, id)
      }
    }
    scheduleSnapshot(context, snapshot)
    rescheduleStoredSnoozes(context)
  }

  fun cancelFire(context: Context, alarmId: String) {
    val manager = context.getSystemService(AlarmManager::class.java) ?: return
    manager.cancel(pendingIntent(context, ACTION_FIRE, alarmId, stableRequestCode(alarmId, false)))
  }

  fun handleAlarmFiredInStore(context: Context, alarmId: String) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = preferences.getString(SCHEDULES_KEY, null) ?: return
    val snapshot = runCatching { JSONObject(raw) }.getOrNull() ?: return
    val alarms = snapshot.optJSONArray("alarms") ?: return
    var modified = false
    for (index in 0 until alarms.length()) {
      val alarm = alarms.optJSONObject(index) ?: continue
      if (alarm.optString("id") != alarmId) continue
      val days = alarm.optJSONArray("days")
      val hasRepeatDays = days != null && days.length() > 0
      if (!hasRepeatDays) {
        alarm.put("enabled", false)
        modified = true
      }
    }
    if (modified) {
      preferences.edit().putString(SCHEDULES_KEY, snapshot.toString()).apply()
    }
    rescheduleStored(context)
  }

  fun cancelAlarm(context: Context, alarmId: String) {
    val manager = context.getSystemService(AlarmManager::class.java) ?: return
    manager.cancel(pendingIntent(context, ACTION_FIRE, alarmId, stableRequestCode(alarmId, false)))
    manager.cancel(pendingIntent(context, ACTION_SNOOZE, alarmId, stableRequestCode(alarmId, true)))
    clearStoredSnooze(context, alarmId)
  }

  fun cancelSnooze(context: Context, alarmId: String) {
    val manager = context.getSystemService(AlarmManager::class.java) ?: return
    manager.cancel(pendingIntent(context, ACTION_SNOOZE, alarmId, stableRequestCode(alarmId, true)))
    clearStoredSnooze(context, alarmId)
  }

  fun setPendingAlarm(
    context: Context,
    alarmId: String,
    title: String,
    heavySleeper: Boolean = false,
    missionBeforeSnooze: Boolean = false,
  ) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    preferences.edit().putString(
      PENDING_KEY,
      JSONObject().apply {
        put("alarmId", alarmId)
        put("title", title)
        put("heavySleeper", heavySleeper)
        put("missionBeforeSnooze", missionBeforeSnooze)
      }.toString(),
    ).apply()
  }

  fun clearPendingAlarm(context: Context, alarmId: String?) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (alarmId.isNullOrBlank()) {
      preferences.edit().remove(PENDING_KEY).apply()
      return
    }
    val raw = preferences.getString(PENDING_KEY, null) ?: return
    val currentId = runCatching { JSONObject(raw).optString("alarmId") }.getOrNull()
    if (currentId == alarmId) {
      preferences.edit().remove(PENDING_KEY).apply()
    }
  }

  fun recordPendingAction(context: Context, alarmId: String, action: String, snoozeMinutes: Int = 0) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    preferences.edit().putString(
      PENDING_ACTION_KEY,
      JSONObject().apply {
        put("alarmId", alarmId)
        put("action", action)
        put("snoozeMinutes", snoozeMinutes)
        put("atMillis", System.currentTimeMillis())
      }.toString(),
    ).apply()
  }

  fun scheduleSnooze(
    context: Context,
    alarmId: String,
    atMillis: Long,
    title: String,
    soundId: String,
    soundUri: String = "",
    volume: Int,
    gradualVolume: Boolean,
    vibration: Boolean,
    vibrationPattern: String,
    heavySleeper: Boolean = false,
    missionBeforeSnooze: Boolean = false,
  ) {
    val manager = context.getSystemService(AlarmManager::class.java) ?: return
    val intent = pendingIntent(context, ACTION_SNOOZE, alarmId, stableRequestCode(alarmId, true)) {
      putExtra(EXTRA_TITLE, title)
      putExtra(EXTRA_SOUND_ID, soundId)
      putExtra(EXTRA_SOUND_URI, soundUri)
      putExtra(EXTRA_VOLUME, volume)
      putExtra(EXTRA_GRADUAL_VOLUME, gradualVolume)
      putExtra(EXTRA_VIBRATION, vibration)
      putExtra(EXTRA_VIBRATION_PATTERN, vibrationPattern)
      putExtra(EXTRA_SNOOZE_ENABLED, true)
      putExtra(EXTRA_SNOOZE_DURATION, 5)
      putExtra(EXTRA_ANTI_SNOOZE, false)
      putExtra(EXTRA_HEAVY_SLEEPER, heavySleeper)
      putExtra(EXTRA_MISSION_BEFORE_SNOOZE, missionBeforeSnooze)
    }
    manager.cancel(intent)
    saveStoredSnooze(
      context = context,
      alarmId = alarmId,
      atMillis = atMillis,
      title = title,
      soundId = soundId,
      soundUri = soundUri,
      volume = volume,
      gradualVolume = gradualVolume,
      vibration = vibration,
      vibrationPattern = vibrationPattern,
      heavySleeper = heavySleeper,
      missionBeforeSnooze = missionBeforeSnooze,
    )
    setAlarm(context, manager, atMillis, intent)
  }

  private fun saveStoredSnooze(
    context: Context,
    alarmId: String,
    atMillis: Long,
    title: String,
    soundId: String,
    soundUri: String,
    volume: Int,
    gradualVolume: Boolean,
    vibration: Boolean,
    vibrationPattern: String,
    heavySleeper: Boolean,
    missionBeforeSnooze: Boolean,
  ) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val snoozes = runCatching { JSONObject(preferences.getString(SNOOZE_KEY, "{}") ?: "{}") }.getOrElse { JSONObject() }
    snoozes.put(
      alarmId,
      JSONObject().apply {
        put("atMillis", atMillis)
        put("title", title)
        put("soundId", soundId)
        put("soundUri", soundUri)
        put("volume", volume)
        put("gradualVolume", gradualVolume)
        put("vibration", vibration)
        put("vibrationPattern", vibrationPattern)
        put("heavySleeper", heavySleeper)
        put("missionBeforeSnooze", missionBeforeSnooze)
      },
    )
    preferences.edit().putString(SNOOZE_KEY, snoozes.toString()).apply()
  }

  fun clearStoredSnooze(context: Context, alarmId: String) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = preferences.getString(SNOOZE_KEY, null) ?: return
    val snoozes = runCatching { JSONObject(raw) }.getOrNull() ?: return
    if (snoozes.has(alarmId)) {
      snoozes.remove(alarmId)
      preferences.edit().putString(SNOOZE_KEY, snoozes.toString()).apply()
    }
  }

  private fun rescheduleStoredSnoozes(context: Context) {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = preferences.getString(SNOOZE_KEY, null) ?: return
    val snoozes = runCatching { JSONObject(raw) }.getOrNull() ?: return
    val now = System.currentTimeMillis()
    val keys = snoozes.keys()
    val toRemove = mutableListOf<String>()
    while (keys.hasNext()) {
      val alarmId = keys.next()
      val entry = snoozes.optJSONObject(alarmId)
      val atMillis = entry?.optLong("atMillis", 0L) ?: 0L
      if (entry == null || atMillis <= now) {
        toRemove.add(alarmId)
        continue
      }
      scheduleSnooze(
        context = context,
        alarmId = alarmId,
        atMillis = atMillis,
        title = entry.optString("title", "Study Sakha Alarm"),
        soundId = entry.optString("soundId", "default"),
        soundUri = entry.optString("soundUri", ""),
        volume = entry.optInt("volume", 100),
        gradualVolume = entry.optBoolean("gradualVolume", false),
        vibration = entry.optBoolean("vibration", true),
        vibrationPattern = entry.optString("vibrationPattern", "Pulse"),
        heavySleeper = entry.optBoolean("heavySleeper", false),
        missionBeforeSnooze = entry.optBoolean("missionBeforeSnooze", false),
      )
    }
    if (toRemove.isNotEmpty()) {
      toRemove.forEach { snoozes.remove(it) }
      preferences.edit().putString(SNOOZE_KEY, snoozes.toString()).apply()
    }
  }

  fun isHeavySleeperAlarm(context: Context, alarmId: String): Boolean {
    val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = preferences.getString(SCHEDULES_KEY, null) ?: return false
    val alarms = runCatching { JSONObject(raw).optJSONArray("alarms") }.getOrNull() ?: return false
    for (index in 0 until alarms.length()) {
      val alarm = alarms.optJSONObject(index) ?: continue
      if (alarm.optString("id") == alarmId) {
        return alarm.optBoolean("heavySleeper", false)
      }
    }
    return false
  }

  fun canScheduleExactAlarms(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
      context.getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() == true

  private fun scheduleSnapshot(context: Context, snapshot: JSONObject?) {
    val alarms = snapshot?.optJSONArray("alarms") ?: return
    for (index in 0 until alarms.length()) {
      val alarm = alarms.optJSONObject(index) ?: continue
      if (!alarm.optBoolean("enabled", false) || alarm.optBoolean("skippedOnce", false)) continue
      val id = alarm.optString("id").takeIf { it.isNotBlank() } ?: continue
      val triggerAt = nextOccurrence(alarm) ?: continue
      val intent = pendingIntent(context, ACTION_FIRE, id, stableRequestCode(id, false)) {
        putExtra(EXTRA_TITLE, alarm.optString("title", "Study Sakha Alarm"))
        putExtra(EXTRA_SOUND_ID, alarm.optString("soundId", "default"))
        putExtra(EXTRA_SOUND_URI, alarm.optString("soundUri", ""))
        putExtra(EXTRA_VOLUME, alarm.optInt("volume", 100))
        putExtra(EXTRA_GRADUAL_VOLUME, alarm.optBoolean("gradualVolume", false))
        putExtra(EXTRA_VIBRATION, alarm.optBoolean("vibration", true))
        putExtra(EXTRA_VIBRATION_PATTERN, alarm.optString("vibrationPattern", "Pulse"))
        putExtra(EXTRA_SNOOZE_ENABLED, alarm.optBoolean("snoozeEnabled", true))
        putExtra(EXTRA_SNOOZE_DURATION, alarm.optInt("snoozeDuration", 5))
        putExtra(EXTRA_ANTI_SNOOZE, alarm.optBoolean("antiSnooze", false))
        putExtra(EXTRA_HEAVY_SLEEPER, alarm.optBoolean("heavySleeper", false))
        putExtra(EXTRA_MISSION_BEFORE_SNOOZE, alarm.optBoolean("missionBeforeSnooze", false))
      }
      setAlarm(context, context.getSystemService(AlarmManager::class.java) ?: continue, triggerAt, intent)
    }
  }

  private fun setAlarm(context: Context, manager: AlarmManager, triggerAt: Long, intent: PendingIntent) {
    runCatching {
      if (canScheduleExactAlarms(context)) {
        val showIntent = (context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent(Intent.ACTION_VIEW)).apply {
          data = Uri.parse("studysakha://alarm")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val showPending = PendingIntent.getActivity(
          context,
          0x33333333,
          showIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        manager.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAt, showPending), intent)
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, intent)
      } else {
        manager.setExact(AlarmManager.RTC_WAKEUP, triggerAt, intent)
      }
    }.onFailure {
      runCatching { manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, intent) }
    }
  }

  private fun nextOccurrence(alarm: JSONObject, nowMillis: Long = System.currentTimeMillis()): Long? {
    val hour = alarm.optInt("hour", -1)
    val minute = alarm.optInt("minute", -1)
    if (hour !in 0..23 || minute !in 0..59) return null
    val specificDate = alarm.optString("specificDate", "")
    if (specificDate.isNotBlank()) {
      val format = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { isLenient = false }
      val date = runCatching { format.parse(specificDate) }.getOrNull() ?: return null
      return Calendar.getInstance().apply {
        time = date
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, minute)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }.timeInMillis.takeIf { it > nowMillis }
    }

    val days = alarm.optJSONArray("days")?.let { array ->
      (0 until array.length()).mapNotNull { dayNumber(array.optString(it)) }.toSet()
    } ?: emptySet()
    for (offset in 0..if (days.isNotEmpty()) 7 else 0) {
      val candidate = Calendar.getInstance().apply {
        timeInMillis = nowMillis
        add(Calendar.DAY_OF_YEAR, offset)
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, minute)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      if (days.isNotEmpty() && candidate.get(Calendar.DAY_OF_WEEK) !in days) continue
      if (candidate.timeInMillis > nowMillis) return candidate.timeInMillis
    }
    return null
  }

  private fun dayNumber(value: String): Int = when (value.take(3).lowercase(Locale.US)) {
    "sun" -> Calendar.SUNDAY
    "mon" -> Calendar.MONDAY
    "tue" -> Calendar.TUESDAY
    "wed" -> Calendar.WEDNESDAY
    "thu" -> Calendar.THURSDAY
    "fri" -> Calendar.FRIDAY
    "sat" -> Calendar.SATURDAY
    else -> -1
  }

  private fun stableRequestCode(alarmId: String, snooze: Boolean): Int =
    (alarmId.hashCode() xor if (snooze) 0x40000000 else 0).and(0x7fffffff)

  private fun pendingIntent(
    context: Context,
    action: String,
    alarmId: String,
    requestCode: Int,
    configureIntent: Intent.() -> Unit = {},
  ): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      requestCode,
      Intent(context, AlarmEngineReceiver::class.java)
        .setAction(action)
        .setData(Uri.parse("studysakha-alarm://$action/$alarmId"))
        .apply {
          putExtra(EXTRA_ALARM_ID, alarmId)
          configureIntent()
        },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}
