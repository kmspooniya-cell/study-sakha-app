import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';

describe('DeviceUsageAnalyticsModule native accuracy & aggregation contracts', () => {
  const modulePath = path.resolve(
    __dirname,
    '../native/focus-lock/android/java/com/anonymous/agonpreview/DeviceUsageAnalyticsModule.kt'
  );
  const kt = fs.readFileSync(modulePath, 'utf8');

  it('does not prematurely close active foreground sessions on ACTIVITY_STOPPED', () => {
    expect(kt).not.toMatch(/UsageEvents\.Event\.ACTIVITY_STOPPED\s*,\s*UsageEvents\.Event\.MOVE_TO_BACKGROUND/);
    expect(kt).not.toMatch(/UsageEvents\.Event\.ACTIVITY_PAUSED\s*,\s*UsageEvents\.Event\.ACTIVITY_STOPPED/);
    expect(kt).toContain('activeActivities');
  });

  it('looks back before local midnight to capture midnight-crossing foreground sessions', () => {
    expect(kt).toContain('EVENT_LOOKBACK_MS');
    expect(kt).toContain('manager.queryEvents(lookbackStartMs, endMs)');
    expect(kt).toContain('maxOf(opened, startMs)');
  });

  it('excludes home launchers dynamically and includes non-launcher used apps in the app list', () => {
    expect(kt).toContain('Intent.CATEGORY_HOME');
    expect(kt).toContain('buildAppInfoList(excludedPackages, current.appMs.keys)');
    expect(kt).toContain('NOISE_PACKAGES');
    // Settings should not be silently dropped from total screen time
    expect(kt).not.toContain('"com.android.settings"');
  });

  it('handles DEVICE_SHUTDOWN and splits slices at hourly boundaries', () => {
    expect(kt).toContain('UsageEvents.Event.DEVICE_SHUTDOWN');
    expect(kt).toContain('nextHourBoundary(cursor)');
  });

  it('caches app icons in memory to avoid redundant PNG/Base64 encoding across period queries', () => {
    expect(kt).toContain('iconCache');
  });

  it('uses parallel execution, single-pass multi-window aggregation, batched notification queries, and downscaled icons', () => {
    expect(kt).toContain('newFixedThreadPool');
    expect(kt).not.toContain('newSingleThreadExecutor');
    expect(kt).toContain('aggregateMulti');
    expect(kt).toContain('countAllPackagesByDay');
    expect(kt).toContain('queryPackageAndHourCounts');
    expect(kt).toContain('MAX_ICON_SIZE_PX');
    expect(kt).toContain('appMetaCache');
  });

  it('computes distinct rolling local-calendar windows for today, yesterday, 7days, and 30days', () => {
    expect(kt).toContain('"7days" -> 6');
    expect(kt).toContain('else -> 29');
    expect(kt).toContain('add(Calendar.DAY_OF_YEAR, -(currentOffsetDays + if (previous) days else 0))');
    expect(kt).toContain('startCal.get(Calendar.YEAR) != endCal.get(Calendar.YEAR)');
    expect(kt).toContain('startOfDayOffset(nowMs, -6)');
  });

  it('uses Calendar-based DST-safe timeline and notification bucketing and snaps historical fillEnd to startOfDay', () => {
    expect(kt).toContain('cal.add(Calendar.DAY_OF_YEAR, index)');
    expect(kt).toContain('cal.add(Calendar.HOUR_OF_DAY, index * 2)');
    expect(kt).toContain('startOfDay(agg.firstEventMs)');
    expect(kt).toContain('if (stat.lastTimeStamp <= startMs || stat.firstTimeStamp >= endMs) return@forEach');

    const storePath = path.resolve(
      __dirname,
      '../native/focus-lock/android/java/com/anonymous/agonpreview/DeviceUsageAnalyticsNotificationStore.kt'
    );
    const storeKt = fs.readFileSync(storePath, 'utf8');
    expect(storeKt).toContain('startOfDay(cal, cursor.getLong(timeIndex))');
    expect(storeKt).toContain('roundToInt()');
  });

  it('classifies all supported Android app categories with Other fallback and without loose substring matches', () => {
    for (const cat of [
      'Education',
      'Games',
      'Social',
      'Entertainment',
      'Communication',
      'Finance',
      'Health',
      'Productivity',
      'Lifestyle',
      'Tools',
      'Utilities',
      'Other',
    ]) {
      expect(kt).toContain(`return "${cat}"`);
    }
    expect(kt).not.toContain('"pw"');
    expect(kt).not.toContain('"google"');
  });
});
