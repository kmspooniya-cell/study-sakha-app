package com.anonymous.agonpreview

import android.app.Activity
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject

class AlarmEngineModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private val missionEngine = AlarmMissionEngine(reactContext)
  private val previewHandler = Handler(Looper.getMainLooper())
  private var previewPlayer: MediaPlayer? = null
  private var previewStopRunnable: Runnable? = null
  private var pendingRingtonePromise: Promise? = null

  private val ringtoneActivityListener: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != REQUEST_RINGTONE_PICKER) return
      val promise = pendingRingtonePromise ?: return
      pendingRingtonePromise = null

      if (resultCode != Activity.RESULT_OK || data == null) {
        promise.resolve(Arguments.createMap().apply {
          putBoolean("ok", false)
          putString("reason", "cancelled")
        })
        return
      }

      val pickedUri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
      }

      if (pickedUri == null) {
        promise.resolve(Arguments.createMap().apply {
          putBoolean("ok", false)
          putString("reason", "cancelled")
        })
        return
      }

      val title = runCatching {
        RingtoneManager.getRingtone(reactContext, pickedUri)?.getTitle(reactContext)
      }.getOrNull()?.takeIf { it.isNotBlank() } ?: "System Ringtone"

      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", true)
        putString("id", "system:${pickedUri}")
        putString("title", title)
        putString("uri", pickedUri.toString())
      })
    }
  }

  init {
    instance = this
    reactContext.addActivityEventListener(ringtoneActivityListener)
  }
  override fun getName() = "StudySakhaAlarmEngine"

  @ReactMethod
  fun syncAlarms(snapshot: String, promise: Promise) {
    try {
      val parsed = JSONObject(snapshot)
      require(parsed.optJSONArray("alarms") != null) { "Alarm snapshot must contain an alarms array" }
      AlarmEngineScheduler.sync(reactContext, parsed.toString())
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_ALARM_SYNC", error.message ?: "Alarm schedules could not be synchronized.", error)
    }
  }

  @ReactMethod
  fun cancelAlarm(alarmId: String, promise: Promise) {
    AlarmEngineScheduler.cancelAlarm(reactContext, alarmId)
    promise.resolve(null)
  }

  @ReactMethod
  fun scheduleSnooze(config: ReadableMap, promise: Promise) {
    try {
      val id = config.getString("alarmId")?.takeIf { it.isNotBlank() } ?: throw IllegalArgumentException("Missing alarmId")
      val at = config.getDouble("atMillis").toLong()
      require(at > System.currentTimeMillis()) { "Snooze time must be in the future" }
      AlarmEngineScheduler.clearPendingAlarm(reactContext, id)
      AlarmPlaybackService.stop(reactContext, id)
      AlarmEngineScheduler.scheduleSnooze(
        reactContext,
        id,
        at,
        config.getString("title") ?: "Study Sakha Alarm",
        config.getString("soundId") ?: "default",
        config.getString("soundUri") ?: "",
        if (config.hasKey("volume")) config.getInt("volume") else 100,
        if (config.hasKey("gradualVolume")) config.getBoolean("gradualVolume") else false,
        if (config.hasKey("vibration")) config.getBoolean("vibration") else true,
        config.getString("vibrationPattern") ?: "Pulse",
        if (config.hasKey("heavySleeper")) config.getBoolean("heavySleeper") else false,
        if (config.hasKey("missionBeforeSnooze")) config.getBoolean("missionBeforeSnooze") else false,
      )
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_ALARM_SNOOZE", error.message ?: "Alarm snooze could not be scheduled.", error)
    }
  }

  @ReactMethod
  fun stopAlarm(alarmId: String, promise: Promise) {
    // Only cancel pending snooze so recurring ACTION_FIRE schedules remain intact.
    AlarmEngineScheduler.cancelSnooze(reactContext, alarmId)
    AlarmEngineScheduler.clearPendingAlarm(reactContext, alarmId)
    AlarmPlaybackService.stop(reactContext, alarmId)
    promise.resolve(null)
  }

  @ReactMethod
  fun peekPendingAlarm(promise: Promise) {
    val preferences = reactContext.getSharedPreferences(AlarmEngineScheduler.PREFS, Context.MODE_PRIVATE)
    val raw = preferences.getString(AlarmEngineScheduler.PENDING_KEY, null)
    if (raw.isNullOrBlank()) {
      promise.resolve(null)
      return
    }
    runCatching {
      val json = JSONObject(raw)
      promise.resolve(Arguments.createMap().apply {
        putString("alarmId", json.optString("alarmId"))
        putString("title", json.optString("title"))
        putBoolean("heavySleeper", json.optBoolean("heavySleeper", false))
        putBoolean("missionBeforeSnooze", json.optBoolean("missionBeforeSnooze", false))
      })
    }.onFailure { promise.resolve(null) }
  }

  @ReactMethod
  fun clearPendingAlarm(alarmId: String, promise: Promise) {
    AlarmEngineScheduler.clearPendingAlarm(reactContext, alarmId)
    promise.resolve(null)
  }

  @ReactMethod
  fun consumePendingAlarm(promise: Promise) {
    val preferences = reactContext.getSharedPreferences(AlarmEngineScheduler.PREFS, Context.MODE_PRIVATE)
    val raw = preferences.getString(AlarmEngineScheduler.PENDING_KEY, null)
    if (raw.isNullOrBlank()) {
      promise.resolve(null)
      return
    }
    preferences.edit().remove(AlarmEngineScheduler.PENDING_KEY).apply()
    runCatching {
      val json = JSONObject(raw)
      promise.resolve(Arguments.createMap().apply {
        putString("alarmId", json.optString("alarmId"))
        putString("title", json.optString("title"))
        putBoolean("heavySleeper", json.optBoolean("heavySleeper", false))
        putBoolean("missionBeforeSnooze", json.optBoolean("missionBeforeSnooze", false))
      })
    }.onFailure { promise.resolve(null) }
  }

  @ReactMethod
  fun consumePendingAction(promise: Promise) {
    val preferences = reactContext.getSharedPreferences(AlarmEngineScheduler.PREFS, Context.MODE_PRIVATE)
    val raw = preferences.getString(AlarmEngineScheduler.PENDING_ACTION_KEY, null)
    if (raw.isNullOrBlank()) {
      promise.resolve(null)
      return
    }
    preferences.edit().remove(AlarmEngineScheduler.PENDING_ACTION_KEY).apply()
    runCatching {
      val json = JSONObject(raw)
      promise.resolve(Arguments.createMap().apply {
        putString("alarmId", json.optString("alarmId"))
        putString("action", json.optString("action"))
        putInt("snoozeMinutes", json.optInt("snoozeMinutes", 0))
      })
    }.onFailure { promise.resolve(null) }
  }

  @ReactMethod
  fun canScheduleExactAlarms(promise: Promise) = promise.resolve(AlarmEngineScheduler.canScheduleExactAlarms(reactContext))

  @ReactMethod
  fun openExactAlarmSettings(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        reactContext.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${reactContext.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_ALARM_SETTINGS", "Exact alarm settings could not be opened.", error)
    }
  }

  @ReactMethod
  fun getAlarmPermissionStatus(promise: Promise) {
    val canExact = AlarmEngineScheduler.canScheduleExactAlarms(reactContext)
    val canFullScreen = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      reactContext.getSystemService(NotificationManager::class.java)?.canUseFullScreenIntent() == true
    } else {
      true
    }
    val notificationsEnabled = NotificationManagerCompat.from(reactContext).areNotificationsEnabled()
    promise.resolve(Arguments.createMap().apply {
      putBoolean("canScheduleExactAlarms", canExact)
      putBoolean("canUseFullScreenIntent", canFullScreen)
      putBoolean("notificationsEnabled", notificationsEnabled)
    })
  }

  @ReactMethod
  fun openFullScreenIntentSettings(promise: Promise) {
    try {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${reactContext.packageName}"))
      } else {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
      }
      reactContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_FSI_SETTINGS", "Full-screen intent settings could not be opened.", error)
    }
  }

  @ReactMethod
  fun openNotificationSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.startActivity(intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("E_NOTIF_SETTINGS", "Notification settings could not be opened.", error)
    }
  }

  @ReactMethod
  fun getMissionCapabilities(promise: Promise) = missionEngine.getCapabilities(promise)

  @ReactMethod
  fun startShakeMission(sessionId: String, target: Int, thresholdG: Double, promise: Promise) =
    missionEngine.startShakeMission(sessionId, target, thresholdG, promise)

  @ReactMethod
  fun startStepMission(sessionId: String, target: Int, promise: Promise) =
    missionEngine.startStepMission(sessionId, target, promise)

  @ReactMethod
  fun stopSensorMission(sessionId: String?, promise: Promise) =
    missionEngine.stopSensorMission(sessionId, promise)

  @ReactMethod
  fun captureBarcode(promise: Promise) =
    missionEngine.captureBarcode(promise)

  @ReactMethod
  fun captureReferencePhoto(alarmId: String, promise: Promise) =
    missionEngine.captureReferencePhoto(alarmId, promise)

  @ReactMethod
  fun deleteReferencePhoto(alarmId: String, promise: Promise) =
    missionEngine.deleteReferencePhoto(alarmId, promise)

  @ReactMethod
  fun hasReferencePhoto(alarmId: String, promise: Promise) =
    missionEngine.hasReferencePhoto(alarmId, promise)

  @ReactMethod
  fun verifyPhotoAgainstReference(alarmId: String, thresholdPercent: Int, promise: Promise) =
    missionEngine.verifyPhotoAgainstReference(alarmId, thresholdPercent, promise)

  @ReactMethod
  fun openSystemRingtonePicker(currentUri: String?, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "no_activity")
      })
      return
    }
    pendingRingtonePromise?.resolve(Arguments.createMap().apply {
      putBoolean("ok", false)
      putString("reason", "cancelled")
    })
    pendingRingtonePromise = promise

    val intent = Intent(RingtoneManager.ACTION_RINGTONE_PICKER).apply {
      putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM or RingtoneManager.TYPE_RINGTONE)
      putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Select Alarm Ringtone")
      putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
      putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)?.let { defaultUri ->
        putExtra(RingtoneManager.EXTRA_RINGTONE_DEFAULT_URI, defaultUri)
      }
      if (!currentUri.isNullOrBlank()) {
        runCatching { Uri.parse(currentUri) }.getOrNull()?.let { existing ->
          putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, existing)
        }
      }
    }

    runCatching {
      activity.startActivityForResult(intent, REQUEST_RINGTONE_PICKER)
    }.onFailure {
      pendingRingtonePromise = null
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "picker_unavailable")
      })
    }
  }

  @ReactMethod
  fun getSystemRingtones(promise: Promise) {
    runCatching {
      val manager = RingtoneManager(reactContext).apply {
        setType(RingtoneManager.TYPE_ALARM or RingtoneManager.TYPE_RINGTONE)
      }
      val list = Arguments.createArray()
      val seenUris = mutableSetOf<String>()
      manager.cursor?.use { cursor ->
        while (cursor.moveToNext() && seenUris.size < 60) {
          val pos = cursor.position
          val uri = manager.getRingtoneUri(pos)?.toString()?.takeIf { it.isNotBlank() } ?: continue
          if (!seenUris.add(uri)) continue
          val title = cursor.getString(RingtoneManager.TITLE_COLUMN_INDEX)?.takeIf { it.isNotBlank() }
            ?: runCatching { manager.getRingtone(pos)?.getTitle(reactContext) }.getOrNull()
            ?: "System Ringtone"
          list.pushMap(Arguments.createMap().apply {
            putString("id", "system:$uri")
            putString("title", title)
            putString("uri", uri)
          })
        }
      }
      promise.resolve(list)
    }.onFailure {
      promise.resolve(Arguments.createArray())
    }
  }

  @ReactMethod
  fun previewRingtone(uri: String?, promise: Promise) {
    stopRingtonePreviewInternal()
    val targetUri = uri?.takeIf { it.isNotBlank() }?.let { runCatching { Uri.parse(it) }.getOrNull() }
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)

    if (targetUri == null) {
      promise.resolve(false)
      return
    }

    runCatching {
      val player = MediaPlayer().apply {
        setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build(),
        )
        setDataSource(reactContext, targetUri)
        prepare()
        start()
      }
      previewPlayer = player
      val stopRunnable = Runnable { stopRingtonePreviewInternal() }
      previewStopRunnable = stopRunnable
      previewHandler.postDelayed(stopRunnable, 4000L)
      promise.resolve(true)
    }.onFailure {
      stopRingtonePreviewInternal()
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun stopRingtonePreview(promise: Promise) {
    stopRingtonePreviewInternal()
    promise.resolve(null)
  }

  private fun stopRingtonePreviewInternal() {
    previewStopRunnable?.let(previewHandler::removeCallbacks)
    previewStopRunnable = null
    previewPlayer?.runCatching {
      if (isPlaying) stop()
      release()
    }
    previewPlayer = null
  }

  override fun invalidate() {
    stopRingtonePreviewInternal()
    reactContext.removeActivityEventListener(ringtoneActivityListener)
    pendingRingtonePromise = null
    missionEngine.cleanup()
    super.invalidate()
  }

  @ReactMethod fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) { }
  @ReactMethod fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) { }

  companion object {
    private const val REQUEST_RINGTONE_PICKER = 9410
    @Volatile private var instance: AlarmEngineModule? = null

    fun emitTriggered(
      alarmId: String,
      title: String,
      heavySleeper: Boolean = false,
      missionBeforeSnooze: Boolean = false,
    ) {
      val module = instance ?: return
      if (!module.reactApplicationContext.hasActiveCatalystInstance()) return
      module.reactApplicationContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("onStudySakhaAlarmTriggered", Arguments.createMap().apply {
          putString("alarmId", alarmId)
          putString("title", title)
          putBoolean("heavySleeper", heavySleeper)
          putBoolean("missionBeforeSnooze", missionBeforeSnooze)
        })
    }

    fun emitAction(alarmId: String, action: String, snoozeMinutes: Int) {
      val module = instance ?: return
      if (!module.reactApplicationContext.hasActiveCatalystInstance()) return
      module.reactApplicationContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("onStudySakhaAlarmAction", Arguments.createMap().apply {
          putString("alarmId", alarmId)
          putString("action", action)
          putInt("snoozeMinutes", snoozeMinutes)
        })
    }
  }
}
