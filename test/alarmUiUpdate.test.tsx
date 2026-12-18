import { describe, expect, it } from '@jest/globals';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Alarm Module UI Refactor & Native System Ringtone Integration', () => {
  const alarmModule = readRepoFile('src/modules/alarm/StudySakhaAlarmModule.tsx');
  const alarmScreen = readRepoFile('screens/StudySakhaAlarmScreen.tsx');
  const alarmNative = readRepoFile('src/modules/alarm/alarmNative.ts');
  const moduleKt = readRepoFile('native/alarm/android/java/com/anonymous/agonpreview/AlarmEngineModule.kt');
  const serviceKt = readRepoFile('native/alarm/android/java/com/anonymous/agonpreview/AlarmPlaybackService.kt');
  const schedulerKt = readRepoFile('native/alarm/android/java/com/anonymous/agonpreview/AlarmEngineScheduler.kt');
  const receiverKt = readRepoFile('native/alarm/android/java/com/anonymous/agonpreview/AlarmEngineReceiver.kt');
  const pluginJs = readRepoFile('plugins/withAlarmEngine.js');

  it('1. replaces top-right 3-dot menu with a Settings gear button in fixed header', () => {
    expect(alarmModule).toContain('testID="alarm-header-settings-button"');
    expect(alarmModule).not.toContain('testID="alarm-header-menu-button"');
    expect(alarmModule).not.toContain('setHeaderMenuOpen');
  });

  it('2. renders separate transparent horizontal scrollable pill tabs for Home, Sleep, Analytics, History, Friends', () => {
    const tabsSection = alarmModule.slice(
      alarmModule.indexOf('const renderHorizontalTabs = () => {'),
      alarmModule.indexOf('const renderDashboardScreen = () => {')
    );
    expect(tabsSection).toContain("id: 'dashboard', label: 'Home'");
    expect(tabsSection).toContain("id: 'sleep', label: 'Sleep'");
    expect(tabsSection).toContain("id: 'stats', label: 'Analytics'");
    expect(tabsSection).toContain("id: 'history', label: 'History'");
    expect(tabsSection).toContain("id: 'friends', label: 'Friends'");
    expect(alarmModule).toContain("backgroundColor: 'transparent'");
  });

  it('3. centers a circular + FAB directly above the fixed bottom nav and removes bottom-left Add Alarm pill', () => {
    expect(alarmModule).toContain('testID="alarm-fab-add"');
    expect(alarmModule).not.toContain('fabWrap:');
    expect(alarmModule).not.toContain('renderAlarmBottomNav');
    expect(alarmModule).toContain('globalBottomNav');
    expect(alarmScreen).toContain("from '../components/Shell'");
    expect(alarmScreen).toContain('<AppBottomNav active="Dashboard" />');
  });

  it('4. aligns UI alarm categories to Wake-up, Study, and Bedtime with legacy normalization', () => {
    const catSection = alarmModule.slice(
      alarmModule.indexOf('const ALARM_CATEGORIES:'),
      alarmModule.indexOf('const SOUND_LIBRARY =')
    );
    expect(catSection).toContain("label: 'Wake-up'");
    expect(catSection).toContain("label: 'Study'");
    expect(catSection).toContain("label: 'Bedtime'");
    expect(catSection).not.toContain("label: 'Revision'");
    expect(catSection).not.toContain("label: 'Mock Test'");
    expect(catSection).not.toContain("label: 'Focus Session'");
    expect(alarmModule).toContain('function normalizeAlarmCategory');
  });

  it('5. removes duplicate alarm title line below time on saved alarm cards', () => {
    const dashboardSection = alarmModule.slice(
      alarmModule.indexOf('const renderDashboardScreen = () => {'),
      alarmModule.indexOf('const renderEditorScreen = () => {')
    );
    expect(dashboardSection).toContain('styles.alarmTimeRow');
    expect(dashboardSection).toContain('styles.alarmRepeatText');
    expect(dashboardSection).not.toContain('<Text variant="CardTitle" numberOfLines={1}');
  });

  it('6. uses minimal editor with Time Selection wheel, 5 section rows, 3 bottom-sheet popups, and 2 dedicated screens', () => {
    const editorSection = alarmModule.slice(
      alarmModule.indexOf('const renderEditorScreen = () => {'),
      alarmModule.indexOf('const renderEditorMissionScreen = () => {')
    );
    expect(editorSection).toContain('testID="alarm-wheel-time-picker"');
    expect(editorSection).toContain('testID="alarm-wheel-hour"');
    expect(editorSection).toContain('testID="alarm-wheel-minute"');
    expect(editorSection).toContain('testID="alarm-wheel-period"');
    expect(editorSection).toContain("label: 'Alarm Details'");
    expect(editorSection).toContain("label: 'Repeat Schedule'");
    expect(editorSection).toContain("label: 'Heavy Sleeper Mode'");
    expect(editorSection).toContain("label: 'Sound & Vibration'");
    expect(editorSection).toContain("label: 'Snooze & Smart Wake-up'");
    expect(alarmModule).toContain("editorModal === 'alarm-details'");
    expect(alarmModule).toContain("editorModal === 'repeat-schedule'");
    expect(alarmModule).toContain("editorModal === 'snooze-settings'");
    expect(alarmModule).toContain('testID="alarm-specific-date-field"');
  });

  it('7. removes red border from Heavy Sleeper Mode and keeps all mission controls in neutral cards', () => {
    const missionSection = alarmModule.slice(
      alarmModule.indexOf('const renderEditorMissionScreen = () => {'),
      alarmModule.indexOf('const renderEditorSoundScreen = () => {')
    );
    expect(missionSection).not.toContain('borderColor: P.rose');
    expect(missionSection).toContain('Heavy Sleeper Mode');
    expect(missionSection).toContain('testID="alarm-editor-qr-scan"');
    expect(missionSection).toContain('testID="alarm-editor-photo-capture"');
  });

  it('8. integrates native Android System Ringtones picker, preview, and URI playback across JS and Kotlin', () => {
    const soundSection = alarmModule.slice(
      alarmModule.indexOf('const renderEditorSoundScreen = () => {'),
      alarmModule.indexOf('const renderEditorModals = () => {')
    );
    expect(soundSection).toContain('SYSTEM RINGTONES');
    expect(soundSection).toContain('Phone System Ringtones');
    expect(soundSection).toContain('testID="alarm-system-ringtones-row"');
    expect(soundSection).toContain('handleOpenSystemRingtones()');

    expect(alarmNative).toContain('openNativeSystemRingtonePicker');
    expect(alarmNative).toContain('getNativeSystemRingtones');
    expect(alarmNative).toContain('previewNativeRingtone');
    expect(alarmNative).toContain('soundUri');

    expect(moduleKt).toContain('RingtoneManager.ACTION_RINGTONE_PICKER');
    expect(moduleKt).toContain('fun openSystemRingtonePicker');
    expect(moduleKt).toContain('fun getSystemRingtones');
    expect(moduleKt).toContain('fun previewRingtone');
    expect(schedulerKt).toContain('EXTRA_SOUND_URI');
    expect(receiverKt).toContain('EXTRA_SOUND_URI');
    expect(serviceKt).toContain('EXTRA_SOUND_URI');
    expect(serviceKt).toContain('setDataSource(this@AlarmPlaybackService, uri)');
    expect(pluginJs).toContain("'android.intent.action.RINGTONE_PICKER'");
  });

  it('9. preserves all 4 alarm themes, Theme Library in Settings, and Reset Default Settings', () => {
    expect(alarmModule).toContain("id: 'starry_sky'");
    expect(alarmModule).toContain("id: 'cozy_study'");
    expect(alarmModule).toContain("id: 'midnight_blue'");
    expect(alarmModule).toContain("id: 'obsidian'");
    expect(alarmModule).toContain('testID="alarm-theme-preview-btn"');
    expect(alarmModule).toContain('testID="alarm-theme-done-btn"');
    expect(alarmModule).toContain('Reset Default Settings');
  });
});
