package com.anonymous.agonpreview

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.MediaStore
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.sqrt

class AlarmMissionEngine(private val reactContext: ReactApplicationContext) {
  private val sensorManager: SensorManager?
    get() = reactContext.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  private val sensorPrefs by lazy {
    reactContext.getSharedPreferences(SENSOR_PREFS, Context.MODE_PRIVATE)
  }

  private var activeSessionId: String? = null
  private var activeSensorType: String? = null
  private var sensorListener: SensorEventListener? = null
  private var shakeCount = 0
  private var shakeTarget = 40
  private var shakeThresholdG = 2.15f
  private var lastShakeElapsedMs = 0L

  private var stepTarget = 25
  private var stepBaseline: Float? = null
  private var stepCount = 0

  private var pendingCameraPromise: Promise? = null
  private var pendingCameraMode: String? = null
  private var pendingAlarmId: String? = null
  private var pendingThresholdPercent: Int = 80
  private var pendingCaptureFile: File? = null

  private val activityEventListener: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != REQUEST_CAMERA_CAPTURE) return
      val promise = pendingCameraPromise ?: return
      val mode = pendingCameraMode
      val alarmId = pendingAlarmId
      val threshold = pendingThresholdPercent
      val captureFile = pendingCaptureFile
      pendingCameraPromise = null
      pendingCameraMode = null
      pendingAlarmId = null
      pendingCaptureFile = null

      if (resultCode != Activity.RESULT_OK) {
        captureFile?.delete()
        promise.resolve(Arguments.createMap().apply {
          putBoolean("ok", false)
          putString("reason", "cancelled")
        })
        return
      }

      val bitmap = decodeCapturedBitmap(captureFile, data)
      if (bitmap == null) {
        captureFile?.delete()
        promise.resolve(Arguments.createMap().apply {
          putBoolean("ok", false)
          putString("reason", "capture_decode_failed")
        })
        return
      }

      when (mode) {
        MODE_BARCODE -> handleBarcodeResult(bitmap, captureFile, promise)
        MODE_PHOTO_REF -> handleReferencePhotoResult(alarmId ?: "default", bitmap, captureFile, promise)
        MODE_PHOTO_VERIFY -> handleVerifyPhotoResult(alarmId ?: "default", threshold, bitmap, captureFile, promise)
        else -> {
          captureFile?.delete()
          promise.resolve(Arguments.createMap().apply {
            putBoolean("ok", false)
            putString("reason", "unknown_mode")
          })
        }
      }
    }
  }

  init {
    reactContext.addActivityEventListener(activityEventListener)
  }

  fun cleanup() {
    stopSensorsInternal()
    reactContext.removeActivityEventListener(activityEventListener)
    pendingCameraPromise?.resolve(Arguments.createMap().apply {
      putBoolean("ok", false)
      putString("reason", "module_invalidated")
    })
    pendingCameraPromise = null
    pendingCameraMode = null
    pendingAlarmId = null
    pendingCaptureFile?.delete()
    pendingCaptureFile = null
  }

  fun getCapabilities(promise: Promise) {
    val sm = sensorManager
    val hasAccelerometer = sm?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null
    val hasStepCounter = sm?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
    val hasStepDetector = sm?.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) != null
    val activityGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
    val cameraGranted = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    promise.resolve(Arguments.createMap().apply {
      putBoolean("hasAccelerometer", hasAccelerometer)
      putBoolean("hasStepCounter", hasStepCounter)
      putBoolean("hasStepDetector", hasStepDetector)
      putBoolean("activityRecognitionGranted", activityGranted)
      putBoolean("cameraGranted", cameraGranted)
    })
  }

  fun startShakeMission(sessionId: String, target: Int, thresholdG: Double, promise: Promise) {
    val sm = sensorManager
    val accel = sm?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    if (sm == null || accel == null) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "sensor_unavailable")
      })
      return
    }
    val clampedTarget = target.coerceIn(1, 200)
    val clampedThreshold = thresholdG.toFloat().coerceIn(1.3f, 4.0f)

    // Keep existing listener and progress if the same session is already active.
    if (activeSessionId == sessionId && activeSensorType == "shake" && sensorListener != null) {
      shakeTarget = clampedTarget
      shakeThresholdG = clampedThreshold
      emitSensorEvent(sessionId, "shake", shakeCount, shakeTarget)
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", true)
        putInt("count", shakeCount)
      })
      return
    }

    stopSensorsInternal(clearPersisted = false)
    val restoredCount = restorePersistedCount(sessionId, "shake", clampedTarget)
    activeSessionId = sessionId
    activeSensorType = "shake"
    shakeCount = restoredCount
    shakeTarget = clampedTarget
    shakeThresholdG = clampedThreshold
    lastShakeElapsedMs = 0L
    persistSensorState(sessionId, "shake", shakeCount, null)

    val listener = object : SensorEventListener {
      override fun onSensorChanged(event: SensorEvent) {
        if (event.sensor?.type != Sensor.TYPE_ACCELEROMETER) return
        if (activeSessionId != sessionId || activeSensorType != "shake") return
        if (shakeCount >= shakeTarget) return
        val x = event.values[0]
        val y = event.values[1]
        val z = event.values[2]
        val gForce = sqrt((x * x + y * y + z * z).toDouble()).toFloat() / SensorManager.GRAVITY_EARTH
        if (gForce >= shakeThresholdG) {
          val now = SystemClock.elapsedRealtime()
          if (lastShakeElapsedMs == 0L || now - lastShakeElapsedMs >= 220L) {
            lastShakeElapsedMs = now
            shakeCount = (shakeCount + 1).coerceAtMost(shakeTarget)
            persistSensorState(sessionId, "shake", shakeCount, null)
            emitSensorEvent(sessionId, "shake", shakeCount, shakeTarget)
          }
        }
      }

      override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    }
    sensorListener = listener
    val registered = sm.registerListener(listener, accel, SensorManager.SENSOR_DELAY_GAME)
    if (!registered) {
      stopSensorsInternal(clearPersisted = false)
    } else if (shakeCount > 0) {
      emitSensorEvent(sessionId, "shake", shakeCount, shakeTarget)
    }
    promise.resolve(Arguments.createMap().apply {
      putBoolean("ok", registered)
      putInt("count", shakeCount)
      if (!registered) putString("reason", "sensor_register_failed")
    })
  }

  fun startStepMission(sessionId: String, target: Int, promise: Promise) {
    val clampedTarget = target.coerceIn(1, 500)
    if (activeSessionId == sessionId && activeSensorType == "steps" && sensorListener != null) {
      stepTarget = clampedTarget
      emitSensorEvent(sessionId, "steps", stepCount, stepTarget)
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", true)
        putInt("count", stepCount)
      })
      return
    }

    stopSensorsInternal(clearPersisted = false)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val granted = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
      if (!granted) {
        requestRuntimePermission(Manifest.permission.ACTIVITY_RECOGNITION, REQUEST_ACTIVITY_PERMISSION) { ok ->
          if (!ok) {
            promise.resolve(Arguments.createMap().apply {
              putBoolean("ok", false)
              putString("reason", "permission_denied")
            })
          } else {
            registerStepListener(sessionId, clampedTarget, promise)
          }
        }
        return
      }
    }
    registerStepListener(sessionId, clampedTarget, promise)
  }

  private fun registerStepListener(sessionId: String, target: Int, promise: Promise) {
    val sm = sensorManager
    val stepCounter = sm?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
    val stepDetector = sm?.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)
    val chosenSensor = stepCounter ?: stepDetector
    if (sm == null || chosenSensor == null) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "sensor_unavailable")
      })
      return
    }
    val restored = restorePersistedStepState(sessionId, target)
    activeSessionId = sessionId
    activeSensorType = "steps"
    stepTarget = target
    stepBaseline = restored.second
    stepCount = restored.first
    persistSensorState(sessionId, "steps", stepCount, stepBaseline)

    val isCounter = chosenSensor.type == Sensor.TYPE_STEP_COUNTER
    val listener = object : SensorEventListener {
      override fun onSensorChanged(event: SensorEvent) {
        if (activeSessionId != sessionId || activeSensorType != "steps") return
        if (stepCount >= stepTarget) return
        if (isCounter) {
          if (event.sensor?.type != Sensor.TYPE_STEP_COUNTER) return
          val totalSinceBoot = event.values.firstOrNull() ?: return
          var base = stepBaseline
          if (base == null) {
            // Establish baseline once per mission session; if restoring after reboot, offset by saved steps.
            base = (totalSinceBoot - stepCount).coerceAtLeast(0f)
            stepBaseline = base
            persistSensorState(sessionId, "steps", stepCount, base)
            return
          }
          if (totalSinceBoot < base) {
            // Device rebooted mid-session: rebase cumulative counter while preserving session progress.
            base = (totalSinceBoot - stepCount).coerceAtLeast(0f)
            stepBaseline = base
            persistSensorState(sessionId, "steps", stepCount, base)
            return
          }
          val delta = (totalSinceBoot - base).toInt().coerceAtLeast(0)
          if (delta > stepCount) {
            stepCount = delta.coerceAtMost(stepTarget)
            persistSensorState(sessionId, "steps", stepCount, base)
            emitSensorEvent(sessionId, "steps", stepCount, stepTarget)
          }
        } else {
          if (event.sensor?.type != Sensor.TYPE_STEP_DETECTOR) return
          if (event.values.isNotEmpty() && event.values[0] >= 1.0f) {
            stepCount = (stepCount + 1).coerceAtMost(stepTarget)
            persistSensorState(sessionId, "steps", stepCount, null)
            emitSensorEvent(sessionId, "steps", stepCount, stepTarget)
          }
        }
      }

      override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    }
    sensorListener = listener
    val registered = sm.registerListener(listener, chosenSensor, SensorManager.SENSOR_DELAY_UI, 0)
    if (!registered) {
      stopSensorsInternal(clearPersisted = false)
    } else if (stepCount > 0) {
      emitSensorEvent(sessionId, "steps", stepCount, stepTarget)
    }
    promise.resolve(Arguments.createMap().apply {
      putBoolean("ok", registered)
      putInt("count", stepCount)
      if (!registered) putString("reason", "sensor_register_failed")
    })
  }

  fun stopSensorMission(sessionId: String?, promise: Promise) {
    if (sessionId.isNullOrBlank() || sessionId == activeSessionId) {
      stopSensorsInternal(clearPersisted = true)
    } else if (sensorPrefs.getString(KEY_SESSION_ID, null) == sessionId) {
      clearPersistedSensorState()
    }
    promise.resolve(null)
  }

  private fun stopSensorsInternal(clearPersisted: Boolean = false) {
    val listener = sensorListener
    if (listener != null) {
      sensorManager?.unregisterListener(listener)
    }
    sensorListener = null
    activeSessionId = null
    activeSensorType = null
    if (clearPersisted) {
      clearPersistedSensorState()
    }
  }

  private fun restorePersistedCount(sessionId: String, type: String, target: Int): Int {
    if (sensorPrefs.getString(KEY_SESSION_ID, null) != sessionId ||
      sensorPrefs.getString(KEY_SENSOR_TYPE, null) != type) {
      clearPersistedSensorState()
      return 0
    }
    return sensorPrefs.getInt(KEY_COUNT, 0).coerceIn(0, target)
  }

  private fun restorePersistedStepState(sessionId: String, target: Int): Pair<Int, Float?> {
    if (sensorPrefs.getString(KEY_SESSION_ID, null) != sessionId ||
      sensorPrefs.getString(KEY_SENSOR_TYPE, null) != "steps") {
      clearPersistedSensorState()
      return 0 to null
    }
    val count = sensorPrefs.getInt(KEY_COUNT, 0).coerceIn(0, target)
    val base = if (sensorPrefs.contains(KEY_STEP_BASELINE)) {
      sensorPrefs.getFloat(KEY_STEP_BASELINE, 0f)
    } else {
      null
    }
    return count to base
  }

  private fun persistSensorState(sessionId: String, type: String, count: Int, baseline: Float?) {
    sensorPrefs.edit().apply {
      putString(KEY_SESSION_ID, sessionId)
      putString(KEY_SENSOR_TYPE, type)
      putInt(KEY_COUNT, count)
      if (baseline != null) {
        putFloat(KEY_STEP_BASELINE, baseline)
      } else {
        remove(KEY_STEP_BASELINE)
      }
      apply()
    }
  }

  private fun clearPersistedSensorState() {
    sensorPrefs.edit().clear().apply()
  }

  fun captureBarcode(promise: Promise) {
    launchCamera(MODE_BARCODE, null, 80, promise)
  }

  fun captureReferencePhoto(alarmId: String, promise: Promise) {
    launchCamera(MODE_PHOTO_REF, alarmId, 80, promise)
  }

  fun deleteReferencePhoto(alarmId: String, promise: Promise) {
    runCatching {
      referenceImageFile(alarmId).delete()
      referenceSignatureFile(alarmId).delete()
    }
    promise.resolve(null)
  }

  fun hasReferencePhoto(alarmId: String, promise: Promise) {
    val exists = referenceSignatureFile(alarmId).exists() && referenceImageFile(alarmId).exists()
    promise.resolve(exists)
  }

  fun verifyPhotoAgainstReference(alarmId: String, thresholdPercent: Int, promise: Promise) {
    val refFile = referenceSignatureFile(alarmId)
    val refImg = referenceImageFile(alarmId)
    if (!refFile.exists() || !refImg.exists()) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "no_reference_photo")
      })
      return
    }
    launchCamera(MODE_PHOTO_VERIFY, alarmId, thresholdPercent.coerceIn(35, 98), promise)
  }

  private fun launchCamera(mode: String, alarmId: String?, thresholdPercent: Int, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "no_active_activity")
      })
      return
    }
    val granted = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    if (!granted) {
      requestRuntimePermission(Manifest.permission.CAMERA, REQUEST_CAMERA_PERMISSION) { ok ->
        if (!ok) {
          promise.resolve(Arguments.createMap().apply {
            putBoolean("ok", false)
            putString("reason", "permission_denied")
          })
        } else {
          startCameraIntent(activity, mode, alarmId, thresholdPercent, promise)
        }
      }
      return
    }
    startCameraIntent(activity, mode, alarmId, thresholdPercent, promise)
  }

  private fun startCameraIntent(
    activity: Activity,
    mode: String,
    alarmId: String?,
    thresholdPercent: Int,
    promise: Promise,
  ) {
    if (pendingCameraPromise != null) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "camera_busy")
      })
      return
    }
    val cacheDir = File(reactContext.cacheDir, "alarm_mission_cache").apply { mkdirs() }
    val outFile = File(cacheDir, "capture_${System.currentTimeMillis()}.jpg")
    val authority = "${reactContext.packageName}.alarm.fileprovider"
    val outUri: Uri = FileProvider.getUriForFile(reactContext, authority, outFile)

    val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
      putExtra(MediaStore.EXTRA_OUTPUT, outUri)
      addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    if (intent.resolveActivity(reactContext.packageManager) == null) {
      outFile.delete()
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "camera_unavailable")
      })
      return
    }

    pendingCameraPromise = promise
    pendingCameraMode = mode
    pendingAlarmId = alarmId
    pendingThresholdPercent = thresholdPercent
    pendingCaptureFile = outFile
    runCatching {
      activity.startActivityForResult(intent, REQUEST_CAMERA_CAPTURE)
    }.onFailure {
      pendingCameraPromise = null
      pendingCameraMode = null
      pendingAlarmId = null
      pendingCaptureFile = null
      outFile.delete()
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "camera_launch_failed")
      })
    }
  }

  private fun decodeCapturedBitmap(file: File?, data: Intent?): Bitmap? {
    if (file != null && file.exists() && file.length() > 0L) {
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(file.absolutePath, bounds)
      var sample = 1
      while (bounds.outWidth / sample > 1280 || bounds.outHeight / sample > 1280) {
        sample *= 2
      }
      val opts = BitmapFactory.Options().apply { inSampleSize = sample }
      BitmapFactory.decodeFile(file.absolutePath, opts)?.let { return it }
    }
    @Suppress("DEPRECATION")
    return data?.extras?.get("data") as? Bitmap
  }

  private fun handleBarcodeResult(bitmap: Bitmap, captureFile: File?, promise: Promise) {
    try {
      val decoded = decodeBarcodeFromBitmap(bitmap)
      if (decoded != null) {
        promise.resolve(Arguments.createMap().apply {
          putBoolean("ok", true)
          putString("code", decoded.first)
          putString("format", decoded.second)
        })
      } else {
        promise.resolve(Arguments.createMap().apply {
          putBoolean("ok", false)
          putString("reason", "no_barcode_found")
        })
      }
    } finally {
      captureFile?.delete()
      bitmap.recycle()
    }
  }

  private fun decodeBarcodeFromBitmap(source: Bitmap): Pair<String, String>? {
    val reader = MultiFormatReader().apply {
      setHints(mapOf(
        DecodeHintType.TRY_HARDER to true,
        DecodeHintType.POSSIBLE_FORMATS to listOf(
          BarcodeFormat.QR_CODE,
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.DATA_MATRIX,
          BarcodeFormat.PDF_417,
        ),
      ))
    }
    val angles = floatArrayOf(0f, 90f, 180f, 270f)
    for (angle in angles) {
      val bmp = if (angle == 0f) source else rotateBitmap(source, angle)
      val w = bmp.width
      val h = bmp.height
      val pixels = IntArray(w * h)
      bmp.getPixels(pixels, 0, w, 0, 0, w, h)
      val rgbSource = RGBLuminanceSource(w, h, pixels)
      val hybrid = BinaryBitmap(HybridBinarizer(rgbSource))
      var result = runCatching { reader.decodeWithState(hybrid) }.getOrNull()
      reader.reset()
      if (result == null) {
        val global = BinaryBitmap(GlobalHistogramBinarizer(rgbSource))
        result = runCatching { reader.decodeWithState(global) }.getOrNull()
        reader.reset()
      }
      if (angle != 0f) bmp.recycle()
      if (result != null && result.text.isNotBlank()) {
        return result.text.trim() to result.barcodeFormat.name
      }
    }
    return null
  }

  private fun rotateBitmap(source: Bitmap, angle: Float): Bitmap {
    val matrix = Matrix().apply { postRotate(angle) }
    return Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
  }

  private fun handleReferencePhotoResult(alarmId: String, bitmap: Bitmap, captureFile: File?, promise: Promise) {
    try {
      val refsDir = File(reactContext.filesDir, "alarm_mission_refs").apply { mkdirs() }
      val refImageFile = File(refsDir, "${sanitizeId(alarmId)}_ref.jpg")
      val scaled = Bitmap.createScaledBitmap(bitmap, 256, 256, true)
      FileOutputStream(refImageFile).use { out ->
        scaled.compress(Bitmap.CompressFormat.JPEG, 85, out)
      }
      val signature = computeImageSignature(scaled)
      scaled.recycle()
      referenceSignatureFile(alarmId).writeText(signature.toString())

      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", true)
        putString("referenceUri", Uri.fromFile(refImageFile).toString())
      })
    } catch (_: Exception) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "reference_save_failed")
      })
    } finally {
      captureFile?.delete()
      bitmap.recycle()
    }
  }

  private fun handleVerifyPhotoResult(
    alarmId: String,
    thresholdPercent: Int,
    bitmap: Bitmap,
    captureFile: File?,
    promise: Promise,
  ) {
    try {
      var refJson = runCatching { JSONObject(referenceSignatureFile(alarmId).readText()) }.getOrNull()
      val refImgFile = referenceImageFile(alarmId)
      if (refJson != null && refJson.optInt("version", 1) < 2 && refImgFile.exists()) {
        // Upgrade legacy v1 signatures on the fly from the stored reference bitmap.
        val refBitmap = BitmapFactory.decodeFile(refImgFile.absolutePath)
        if (refBitmap != null) {
          val upgraded = computeImageSignature(refBitmap)
          refBitmap.recycle()
          refJson = upgraded
          runCatching { referenceSignatureFile(alarmId).writeText(upgraded.toString()) }
        }
      }
      if (refJson == null) {
        promise.resolve(Arguments.createMap().apply {
          putBoolean("ok", false)
          putString("reason", "no_reference_photo")
        })
        return
      }
      val scaled = Bitmap.createScaledBitmap(bitmap, 256, 256, true)
      val currentSig = computeImageSignature(scaled)
      scaled.recycle()
      val similarity = computeSignatureSimilarity(refJson, currentSig)
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", true)
        putBoolean("matched", similarity >= thresholdPercent)
        putInt("similarity", similarity)
        putInt("threshold", thresholdPercent)
      })
    } catch (_: Exception) {
      promise.resolve(Arguments.createMap().apply {
        putBoolean("ok", false)
        putString("reason", "photo_compare_failed")
      })
    } finally {
      captureFile?.delete()
      bitmap.recycle()
    }
  }

  private fun cropCenterBitmap(bitmap: Bitmap, fraction: Double = 0.72): Bitmap {
    val w = bitmap.width
    val h = bitmap.height
    val cw = (w * fraction).toInt().coerceIn(16, w)
    val ch = (h * fraction).toInt().coerceIn(16, h)
    val left = ((w - cw) / 2).coerceAtLeast(0)
    val top = ((h - ch) / 2).coerceAtLeast(0)
    return Bitmap.createBitmap(bitmap, left, top, cw, ch)
  }

  private fun computeImageSignature(bitmap: Bitmap): JSONObject {
    // Focus on the central object region to reduce sensitivity to background changes.
    val centerCrop = cropCenterBitmap(bitmap, 0.72)

    // 1. 12x12 local-normalized center luminance grid (for shift-tolerant NCC).
    val lumaBmp = Bitmap.createScaledBitmap(centerCrop, 12, 12, true)
    val lumaArr = JSONArray()
    val rawLuma = DoubleArray(144)
    var lumaSum = 0.0
    for (y in 0 until 12) {
      for (x in 0 until 12) {
        val c = lumaBmp.getPixel(x, y)
        val l = 0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)
        rawLuma[y * 12 + x] = l
        lumaSum += l
      }
    }
    lumaBmp.recycle()
    val meanLuma = lumaSum / 144.0
    var lumaStd = 0.0
    for (v in rawLuma) lumaStd += (v - meanLuma) * (v - meanLuma)
    lumaStd = sqrt(lumaStd / 144.0).coerceAtLeast(1.0)
    for (v in rawLuma) {
      lumaArr.put(((v - meanLuma) / lumaStd).coerceIn(-3.0, 3.0))
    }

    // 2. Center-weighted HSV color histogram (12 hue x 3 sat = 36 chromatic + 4 neutral = 40 bins).
    // Illumination-invariant & shift/rotation/scale tolerant.
    val colorBmp = Bitmap.createScaledBitmap(centerCrop, 32, 32, true)
    val colorBins = DoubleArray(40)
    val hsv = FloatArray(3)
    var colorWeightSum = 0.0
    for (y in 0 until 32) {
      val dy = (y - 15.5) / 15.5
      for (x in 0 until 32) {
        val dx = (x - 15.5) / 15.5
        val radialW = exp(-1.6 * (dx * dx + dy * dy))
        val c = colorBmp.getPixel(x, y)
        Color.RGBToHSV(Color.red(c), Color.green(c), Color.blue(c), hsv)
        val hue = hsv[0] // 0..360
        val sat = hsv[1] // 0..1
        val valB = hsv[2] // 0..1
        if (sat < 0.16f || valB < 0.10f) {
          val nBin = ((valB * 4f).toInt()).coerceIn(0, 3)
          colorBins[36 + nBin] += radialW
        } else {
          val hueIdx = ((hue / 30f).toInt()) % 12
          val satIdx = if (sat < 0.40f) 0 else if (sat < 0.70f) 1 else 2
          val nextHue = (hueIdx + 1) % 12
          // Soften bin boundaries for minor white-balance / lighting shifts.
          colorBins[hueIdx * 3 + satIdx] += radialW * 0.78
          colorBins[nextHue * 3 + satIdx] += radialW * 0.22
        }
        colorWeightSum += radialW
      }
    }
    colorBmp.recycle()
    val colorHistArr = JSONArray()
    val cNorm = colorWeightSum.coerceAtLeast(1e-6)
    for (b in colorBins) colorHistArr.put(b / cNorm)

    // 3. 32x32 Edge / Gradient Orientation Histogram (8 unsigned bins, radial center-weighted).
    // Captures object shape/texture independent of lighting and color.
    val edgeBmp = Bitmap.createScaledBitmap(centerCrop, 32, 32, true)
    val gray = DoubleArray(32 * 32)
    for (y in 0 until 32) {
      for (x in 0 until 32) {
        val c = edgeBmp.getPixel(x, y)
        gray[y * 32 + x] = 0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)
      }
    }
    edgeBmp.recycle()
    val hogBins = DoubleArray(8)
    var hogSum = 0.0
    for (y in 1 until 31) {
      val dy = (y - 15.5) / 15.5
      for (x in 1 until 31) {
        val dx = (x - 15.5) / 15.5
        val radialW = exp(-1.2 * (dx * dx + dy * dy))
        val gx = gray[y * 32 + (x + 1)] - gray[y * 32 + (x - 1)]
        val gy = gray[(y + 1) * 32 + x] - gray[(y - 1) * 32 + x]
        val mag = sqrt(gx * gx + gy * gy) * radialW
        if (mag > 4.0) {
          var angle = atan2(gy, gx) * 180.0 / PI
          if (angle < 0) angle += 180.0
          val bin = ((angle / 22.5).toInt()).coerceIn(0, 7)
          hogBins[bin] += mag
          hogSum += mag
        }
      }
    }
    val hogArr = JSONArray()
    val hNorm = hogSum.coerceAtLeast(1e-6)
    for (b in hogBins) hogArr.put(b / hNorm)

    // 4. Center-crop 8x8 dHash.
    val hashBmp = Bitmap.createScaledBitmap(centerCrop, 9, 8, true)
    val dHashArr = JSONArray()
    for (y in 0 until 8) {
      for (x in 0 until 8) {
        val c1 = hashBmp.getPixel(x, y)
        val c2 = hashBmp.getPixel(x + 1, y)
        val l1 = 0.299 * Color.red(c1) + 0.587 * Color.green(c1) + 0.114 * Color.blue(c1)
        val l2 = 0.299 * Color.red(c2) + 0.587 * Color.green(c2) + 0.114 * Color.blue(c2)
        dHashArr.put(if (l1 > l2) 1 else 0)
      }
    }
    hashBmp.recycle()
    centerCrop.recycle()

    return JSONObject().apply {
      put("version", 2)
      put("luma12", lumaArr)
      put("colorHist", colorHistArr)
      put("hog", hogArr)
      put("dhash", dHashArr)
    }
  }

  private fun computeShiftTolerantLumaNcc(a: JSONArray, b: JSONArray): Double {
    val size = 12
    if (a.length() < size * size || b.length() < size * size) return 0.0
    var bestScore = 0.0
    for (dy in -2..2) {
      for (dx in -2..2) {
        var dot = 0.0
        var normA = 0.0
        var normB = 0.0
        for (y in 0 until size) {
          val by = y + dy
          if (by !in 0 until size) continue
          val wy = 1.0 - 0.45 * abs((y - 5.5) / 5.5)
          for (x in 0 until size) {
            val bx = x + dx
            if (bx !in 0 until size) continue
            val wx = 1.0 - 0.45 * abs((x - 5.5) / 5.5)
            val w = wx * wy
            val va = a.optDouble(y * size + x)
            val vb = b.optDouble(by * size + bx)
            dot += w * va * vb
            normA += w * va * va
            normB += w * vb * vb
          }
        }
        if (normA > 1e-6 && normB > 1e-6) {
          val ncc = (dot / (sqrt(normA) * sqrt(normB))).coerceIn(0.0, 1.0)
          if (ncc > bestScore) bestScore = ncc
        }
      }
    }
    return bestScore
  }

  private fun computeBhattacharyya(a: JSONArray, b: JSONArray): Double {
    val len = min(a.length(), b.length())
    if (len == 0) return 0.0
    var sum = 0.0
    for (i in 0 until len) {
      val va = a.optDouble(i).coerceAtLeast(0.0)
      val vb = b.optDouble(i).coerceAtLeast(0.0)
      sum += sqrt(va * vb)
    }
    return sum.coerceIn(0.0, 1.0)
  }

  private fun computeShiftTolerantDHash(a: JSONArray, b: JSONArray): Double {
    if (a.length() < 64 || b.length() < 64) return 0.0
    var bestRatio = 0.0
    for (dy in -1..1) {
      for (dx in -1..1) {
        var matches = 0
        var total = 0
        for (y in 0 until 8) {
          val by = y + dy
          if (by !in 0 until 8) continue
          for (x in 0 until 8) {
            val bx = x + dx
            if (bx !in 0 until 8) continue
            if (a.optInt(y * 8 + x) == b.optInt(by * 8 + bx)) matches++
            total++
          }
        }
        if (total > 0) {
          val ratio = matches.toDouble() / total
          if (ratio > bestRatio) bestRatio = ratio
        }
      }
    }
    return ((bestRatio - 0.5) * 2.0).coerceIn(0.0, 1.0)
  }

  private fun computeSignatureSimilarity(a: JSONObject, b: JSONObject): Int {
    if (a.optInt("version", 1) >= 2 && b.optInt("version", 1) >= 2) {
      val lumaA = a.optJSONArray("luma12") ?: return 0
      val lumaB = b.optJSONArray("luma12") ?: return 0
      val colorA = a.optJSONArray("colorHist") ?: return 0
      val colorB = b.optJSONArray("colorHist") ?: return 0
      val hogA = a.optJSONArray("hog") ?: return 0
      val hogB = b.optJSONArray("hog") ?: return 0
      val hashA = a.optJSONArray("dhash") ?: return 0
      val hashB = b.optJSONArray("dhash") ?: return 0

      val lumaScore = computeShiftTolerantLumaNcc(lumaA, lumaB)
      val colorScore = computeBhattacharyya(colorA, colorB)
      val hogScore = computeBhattacharyya(hogA, hogB)
      val dHashScore = computeShiftTolerantDHash(hashA, hashB)

      // Balanced object-identity fusion:
      // 35% center-weighted HSV histogram + 30% shift-tolerant structure NCC +
      // 20% edge orientation (shape/texture) + 15% shift-tolerant dHash.
      val combined = 0.35 * colorScore + 0.30 * lumaScore + 0.20 * hogScore + 0.15 * dHashScore
      return (combined * 100.0).toInt().coerceIn(0, 100)
    }

    // Legacy v1 fallback if neither side has v2 fields.
    val lumaA = a.optJSONArray("luma") ?: return 0
    val lumaB = b.optJSONArray("luma") ?: return 0
    val rgbA = a.optJSONArray("rgb") ?: return 0
    val rgbB = b.optJSONArray("rgb") ?: return 0
    val hashA = a.optJSONArray("dhash") ?: return 0
    val hashB = b.optJSONArray("dhash") ?: return 0

    var dot = 0.0
    var normA = 0.0
    var normB = 0.0
    val lLen = minOf(lumaA.length(), lumaB.length())
    for (i in 0 until lLen) {
      val va = lumaA.optDouble(i)
      val vb = lumaB.optDouble(i)
      dot += va * vb
      normA += va * va
      normB += vb * vb
    }
    val lumaScore = if (normA > 0 && normB > 0) (dot / (sqrt(normA) * sqrt(normB))).coerceIn(0.0, 1.0) else 0.0

    var rgbDiff = 0.0
    val rLen = minOf(rgbA.length(), rgbB.length())
    for (i in 0 until rLen) {
      rgbDiff += abs(rgbA.optDouble(i) - rgbB.optDouble(i))
    }
    val rgbScore = if (rLen > 0) (1.0 - (rgbDiff / rLen)).coerceIn(0.0, 1.0) else 0.0

    var hashMatches = 0
    val hLen = minOf(hashA.length(), hashB.length())
    for (i in 0 until hLen) {
      if (hashA.optInt(i) == hashB.optInt(i)) hashMatches++
    }
    val rawHashRatio = if (hLen > 0) hashMatches.toDouble() / hLen else 0.0
    val dHashScore = ((rawHashRatio - 0.5) * 2.0).coerceIn(0.0, 1.0)

    val combined = 0.45 * lumaScore + 0.35 * rgbScore + 0.20 * dHashScore
    return (combined * 100.0).toInt().coerceIn(0, 100)
  }

  private fun referenceImageFile(alarmId: String): File {
    val refsDir = File(reactContext.filesDir, "alarm_mission_refs").apply { mkdirs() }
    return File(refsDir, "${sanitizeId(alarmId)}_ref.jpg")
  }

  private fun referenceSignatureFile(alarmId: String): File {
    val refsDir = File(reactContext.filesDir, "alarm_mission_refs").apply { mkdirs() }
    return File(refsDir, "${sanitizeId(alarmId)}_sig.json")
  }

  private fun sanitizeId(raw: String): String =
    raw.replace(Regex("[^a-zA-Z0-9_-]"), "_").ifBlank { "default" }

  private fun requestRuntimePermission(permission: String, requestCode: Int, callback: (Boolean) -> Unit) {
    val activity = reactContext.currentActivity as? PermissionAwareActivity
    if (activity == null) {
      callback(false)
      return
    }
    activity.requestPermissions(
      arrayOf(permission),
      requestCode,
      PermissionListener { code, _, grantResults ->
        if (code != requestCode) return@PermissionListener false
        val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
        callback(granted)
        true
      },
    )
  }

  private fun emitSensorEvent(sessionId: String, type: String, count: Int, target: Int) {
    if (!reactContext.hasActiveCatalystInstance()) return
    reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("onStudySakhaMissionSensor", Arguments.createMap().apply {
        putString("sessionId", sessionId)
        putString("type", type)
        putInt("count", count)
        putInt("target", target)
      })
  }

  companion object {
    private const val SENSOR_PREFS = "study_sakha_alarm_mission_sensor_prefs"
    private const val KEY_SESSION_ID = "session_id"
    private const val KEY_SENSOR_TYPE = "sensor_type"
    private const val KEY_COUNT = "count"
    private const val KEY_STEP_BASELINE = "step_baseline"
    private const val REQUEST_CAMERA_CAPTURE = 49101
    private const val REQUEST_CAMERA_PERMISSION = 49102
    private const val REQUEST_ACTIVITY_PERMISSION = 49103
    private const val MODE_BARCODE = "barcode"
    private const val MODE_PHOTO_REF = "photo_ref"
    private const val MODE_PHOTO_VERIFY = "photo_verify"
  }
}
