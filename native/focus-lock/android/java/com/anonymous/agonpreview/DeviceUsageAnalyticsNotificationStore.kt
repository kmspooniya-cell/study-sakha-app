package com.anonymous.agonpreview

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.util.Calendar
import kotlin.math.roundToInt

/** Stores only notification package names and timestamps; no notification content is persisted. */
internal class DeviceUsageAnalyticsNotificationStore(context: Context) : SQLiteOpenHelper(
  context.applicationContext,
  DATABASE_NAME,
  null,
  DATABASE_VERSION,
) {
  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE notification_events (id INTEGER PRIMARY KEY AUTOINCREMENT, package_name TEXT NOT NULL, event_time INTEGER NOT NULL)")
    db.execSQL("CREATE INDEX notification_events_time_idx ON notification_events(event_time)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    db.execSQL("DROP TABLE IF EXISTS notification_events")
    onCreate(db)
  }

  fun record(packageName: String, timestamp: Long) {
    writableDatabase.insert("notification_events", null, android.content.ContentValues().apply {
      put("package_name", packageName)
      put("event_time", timestamp)
    })
    writableDatabase.delete("notification_events", "event_time < ?", arrayOf((timestamp - RETENTION_MS).toString()))
  }

  fun queryPackageAndHourCounts(startMs: Long, endMs: Long): Pair<Map<String, Int>, Map<Long, Int>> {
    val packageCounts = mutableMapOf<String, Int>()
    val hourCounts = mutableMapOf<Long, Int>()
    readableDatabase.query(
      "notification_events",
      arrayOf("package_name", "event_time"),
      "event_time >= ? AND event_time < ?",
      arrayOf(startMs.toString(), endMs.toString()),
      null,
      null,
      null,
    ).use { cursor ->
      val pkgIndex = cursor.getColumnIndexOrThrow("package_name")
      val timeIndex = cursor.getColumnIndexOrThrow("event_time")
      while (cursor.moveToNext()) {
        val pkg = cursor.getString(pkgIndex)
        packageCounts[pkg] = (packageCounts[pkg] ?: 0) + 1
        val bucket = cursor.getLong(timeIndex) / HOUR_MS
        hourCounts[bucket] = (hourCounts[bucket] ?: 0) + 1
      }
    }
    return packageCounts to hourCounts
  }

  fun countAllPackagesByDay(startMs: Long, endMs: Long): Map<String, IntArray> {
    val result = mutableMapOf<String, IntArray>()
    val cal = Calendar.getInstance()
    val startDayMs = startOfDay(cal, startMs)
    readableDatabase.query(
      "notification_events",
      arrayOf("package_name", "event_time"),
      "event_time >= ? AND event_time < ?",
      arrayOf(startMs.toString(), endMs.toString()),
      null,
      null,
      null,
    ).use { cursor ->
      val pkgIndex = cursor.getColumnIndexOrThrow("package_name")
      val timeIndex = cursor.getColumnIndexOrThrow("event_time")
      while (cursor.moveToNext()) {
        val eventDayMs = startOfDay(cal, cursor.getLong(timeIndex))
        val index = ((eventDayMs - startDayMs).toDouble() / DAY_MS).roundToInt()
        if (index in 0 until 7) {
          val pkg = cursor.getString(pkgIndex)
          val counts = result.getOrPut(pkg) { IntArray(7) }
          counts[index]++
        }
      }
    }
    return result
  }

  fun countByPackage(startMs: Long, endMs: Long): Map<String, Int> {
    val result = mutableMapOf<String, Int>()
    readableDatabase.query(
      "notification_events",
      arrayOf("package_name", "COUNT(*) AS count"),
      "event_time >= ? AND event_time < ?",
      arrayOf(startMs.toString(), endMs.toString()),
      "package_name",
      null,
      null,
    ).use { cursor ->
      val packageIndex = cursor.getColumnIndexOrThrow("package_name")
      val countIndex = cursor.getColumnIndexOrThrow("count")
      while (cursor.moveToNext()) result[cursor.getString(packageIndex)] = cursor.getInt(countIndex)
    }
    return result
  }

  fun countByPackageAndDay(packageName: String, startMs: Long, endMs: Long): List<Int> {
    val result = MutableList(7) { 0 }
    val cal = Calendar.getInstance()
    val startDayMs = startOfDay(cal, startMs)
    readableDatabase.query(
      "notification_events",
      arrayOf("event_time"),
      "package_name = ? AND event_time >= ? AND event_time < ?",
      arrayOf(packageName, startMs.toString(), endMs.toString()),
      null,
      null,
      "event_time ASC",
    ).use { cursor ->
      val timeIndex = cursor.getColumnIndexOrThrow("event_time")
      while (cursor.moveToNext()) {
        val eventDayMs = startOfDay(cal, cursor.getLong(timeIndex))
        val index = ((eventDayMs - startDayMs).toDouble() / DAY_MS).roundToInt()
        if (index in result.indices) result[index]++
      }
    }
    return result
  }

  fun countByHour(startMs: Long, endMs: Long): Map<Long, Int> {
    val result = mutableMapOf<Long, Int>()
    readableDatabase.query(
      "notification_events",
      arrayOf("event_time"),
      "event_time >= ? AND event_time < ?",
      arrayOf(startMs.toString(), endMs.toString()),
      null,
      null,
      "event_time ASC",
    ).use { cursor ->
      val timeIndex = cursor.getColumnIndexOrThrow("event_time")
      while (cursor.moveToNext()) {
        val bucket = cursor.getLong(timeIndex) / HOUR_MS
        result[bucket] = (result[bucket] ?: 0) + 1
      }
    }
    return result
  }

  private fun startOfDay(cal: Calendar, timestamp: Long): Long {
    cal.timeInMillis = timestamp
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    return cal.timeInMillis
  }

  companion object {
    private const val DATABASE_NAME = "study_sakha_device_usage.db"
    private const val DATABASE_VERSION = 1
    private const val RETENTION_MS = 60L * 24L * 60L * 60L * 1000L
    private const val HOUR_MS = 60L * 60L * 1000L
    private const val DAY_MS = 24L * HOUR_MS
  }
}
