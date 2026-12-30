const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
  withStringsXml,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SOURCE_ROOT = path.join('native', 'focus-lock', 'android');
const KOTLIN_FILES = [
  'FocusLockModule.kt',
  'FocusLockAccessibilityService.kt',
  'FocusLockBlockingActivity.kt',
  'FocusLockAlarm.kt',
  'FocusLockBootReceiver.kt',
  'FocusLockScreenStateReceiver.kt',
  'FocusLockSessionTiming.kt',
  'FocusLockProtectionSources.kt',
  'FocusLockUsageLimits.kt',
  'FocusLockPackage.kt',
  'DeviceUsageAnalyticsModule.kt',
  'DeviceUsageAnalyticsNotificationStore.kt',
  'StudySakhaNotificationListener.kt',
];
const VPN_FILES = ['FocusInternetVpnService.kt', 'InternetProtectionModule.kt', 'InternetProtectionPackage.kt'];
const SCHEDULE_FILES = ['NormalScheduleManager.kt', 'NormalScheduleAlarmReceiver.kt'];

function addUnique(items, item, name) {
  if (!items.some((candidate) => candidate.$?.['android:name'] === name)) items.push(item);
}

function withFocusLockSources(config) {
  return withDangerousMod(config, ['android', async (modConfig) => {
    const sourceRoot = path.join(modConfig.modRequest.projectRoot, SOURCE_ROOT);
    const packageName = modConfig.android?.package || 'com.anonymous.agonpreview';
    const packagePath = packageName.split('.').join(path.sep);
    const destinationRoot = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'src', 'main');
    const kotlinDestination = path.join(destinationRoot, 'java', packagePath);

    fs.mkdirSync(kotlinDestination, { recursive: true });
    for (const fileName of KOTLIN_FILES) {
      const rawKotlin = fs.readFileSync(path.join(sourceRoot, 'java', 'com', 'anonymous', 'agonpreview', fileName), 'utf8');
      const renderedKotlin = packageName === 'com.anonymous.agonpreview'
        ? rawKotlin
        : rawKotlin
            .replace(/^package com\.anonymous\.agonpreview/m, `package ${packageName}`)
            .replace(/com\.anonymous\.agonpreview\.FOCUS_LOCK_EXPIRED/g, `${packageName}.FOCUS_LOCK_EXPIRED`);
      fs.writeFileSync(path.join(kotlinDestination, fileName), renderedKotlin, 'utf8');
    }
    const vpnDestination = path.join(kotlinDestination, 'vpn');
    fs.mkdirSync(vpnDestination, { recursive: true });
    for (const fileName of VPN_FILES) {
      const rawKotlin = fs.readFileSync(path.join(sourceRoot, 'java', 'com', 'anonymous', 'agonpreview', 'vpn', fileName), 'utf8');
      fs.writeFileSync(path.join(vpnDestination, fileName), rawKotlin.replace(/com\.anonymous\.agonpreview/g, packageName), 'utf8');
    }
    const scheduleDestination = path.join(kotlinDestination, 'schedule');
    fs.mkdirSync(scheduleDestination, { recursive: true });
    for (const fileName of SCHEDULE_FILES) {
      const rawKotlin = fs.readFileSync(path.join(sourceRoot, 'java', 'com', 'anonymous', 'agonpreview', 'schedule', fileName), 'utf8');
      fs.writeFileSync(path.join(scheduleDestination, fileName), rawKotlin.replace(/com\.anonymous\.agonpreview/g, packageName), 'utf8');
    }

    const adminSource = path.join(sourceRoot, 'java', 'com', 'anonymous', 'agonpreview', 'admin', 'UninstallProtectionModule.kt');
    const adminDestination = path.join(kotlinDestination, 'admin');
    fs.mkdirSync(adminDestination, { recursive: true });
    const rawAdmin = fs.readFileSync(adminSource, 'utf8');
    const renderedAdmin = rawAdmin
      .replace(/^package com\.anonymous\.agonpreview\.admin/m, `package ${packageName}.admin`)
      .replace(/com\.anonymous\.agonpreview/g, packageName);
    fs.writeFileSync(path.join(adminDestination, 'UninstallProtectionModule.kt'), renderedAdmin, 'utf8');

    const resourceDestination = path.join(destinationRoot, 'res', 'xml');
    fs.mkdirSync(resourceDestination, { recursive: true });
    const rawXml = fs.readFileSync(path.join(sourceRoot, 'res', 'xml', 'focus_lock_service.xml'), 'utf8');
    const renderedXml = packageName === 'com.anonymous.agonpreview'
      ? rawXml
      : rawXml.replace(/com\.anonymous\.agonpreview\.MainActivity/g, `${packageName}.MainActivity`);
    fs.writeFileSync(path.join(resourceDestination, 'focus_lock_service.xml'), renderedXml, 'utf8');
    for (const fileName of ['device_admin.xml', 'accessibility_service_config.xml']) {
      fs.copyFileSync(path.join(sourceRoot, 'res', 'xml', fileName), path.join(resourceDestination, fileName));
    }

    const appGradlePath = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'build.gradle');
    if (fs.existsSync(appGradlePath)) {
      let appGradle = fs.readFileSync(appGradlePath, 'utf8');
      if (!appGradle.includes('androidx.security:security-crypto')) {
        appGradle = appGradle.replace(/dependencies\s*\{/, 'dependencies {\n    implementation("androidx.security:security-crypto:1.1.0-alpha06")');
      }
      fs.writeFileSync(appGradlePath, appGradle, 'utf8');
    }
    return modConfig;
  }]);
}

function withFocusLockRegistration(config) {
  return withMainApplication(config, (mod) => {
    const contents = mod.modResults.contents;
    const packageName = mod.modRequest.projectRoot
      ? (config.android?.package || 'com.anonymous.agonpreview')
      : 'com.anonymous.agonpreview';
    const uninstallImport = `import ${packageName}.admin.UninstallProtectionPackage`;
    if (!mod.modResults.contents.includes(uninstallImport)) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /(package [^\n]+\n)/,
        `$1\n${uninstallImport}\n`
      );
    }
    if (!contents.includes('add(FocusLockPackage())')) {
      const marker = 'PackageList(this).packages.apply {';
      if (!contents.includes(marker)) {
        throw new Error('Focus Lock could not register: the generated MainApplication package list was not found.');
      }
      mod.modResults.contents = mod.modResults.contents.replace(marker, `${marker}\n          add(FocusLockPackage())`);
    }
    const vpnImport = `import ${packageName}.vpn.InternetProtectionPackage`;
    if (!mod.modResults.contents.includes(vpnImport)) {
      mod.modResults.contents = mod.modResults.contents.replace(/(package [^\n]+\n)/, `$1\n${vpnImport}\n`);
    }
    if (!mod.modResults.contents.includes('add(InternetProtectionPackage())')) {
      mod.modResults.contents = mod.modResults.contents.replace(/(add\(FocusLockPackage\(\)\))/, '$1\n          add(InternetProtectionPackage())');
    }
    if (!mod.modResults.contents.includes('add(UninstallProtectionPackage())')) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /(add\(FocusLockPackage\(\)\))/,
        '$1\n          add(UninstallProtectionPackage())'
      );
    }
    return mod;
  });
}

/** Keeps the AccessibilityService contract present when Expo regenerates Android files. */
module.exports = function withFocusLock(config) {
  config = withFocusLockSources(config);
  config = withFocusLockRegistration(config);
  config = withStringsXml(config, (mod) => {
    const resources = mod.modResults.resources && typeof mod.modResults.resources === 'object'
      ? mod.modResults.resources
      : {};
    const strings = Array.isArray(resources.string) ? resources.string : [];
    if (!strings.some((item) => item.$?.name === 'focus_lock_accessibility_description')) {
      strings.push({
        $: { name: 'focus_lock_accessibility_description' },
        _: 'Study Sakha uses foreground app changes to show a focus reminder for the apps you selected. It does not read or store screen content.',
      });
    }
    if (!strings.some((item) => item.$?.name === 'accessibility_guard_description')) {
      strings.push({
        $: { name: 'accessibility_guard_description' },
        _: 'Study Sakha uses Accessibility to detect Settings, Device Admin, App Info, and Package Installer screens when uninstall protection is active, then redirects tampering attempts and shows an in-app lock overlay. It does not read or store messages, passwords, or private screen content.',
      });
    }
    mod.modResults.resources = { ...resources, string: strings };
    return mod;
  });
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults;
    const permissions = manifest.manifest['uses-permission'] ?? [];
    if (!permissions.some((item) => item.$?.['android:name'] === 'android.permission.PACKAGE_USAGE_STATS')) {
      permissions.push({ $: { 'android:name': 'android.permission.PACKAGE_USAGE_STATS', 'tools:ignore': 'ProtectedPermissions' } });
    }
    if (!permissions.some((item) => item.$?.['android:name'] === 'android.permission.RECEIVE_BOOT_COMPLETED')) {
      permissions.push({ $: { 'android:name': 'android.permission.RECEIVE_BOOT_COMPLETED' } });
    }
    for (const permission of [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
    ]) {
      if (!permissions.some((item) => item.$?.['android:name'] === permission)) {
        permissions.push({ $: { 'android:name': permission } });
      }
    }
    if (!permissions.some((item) => item.$?.['android:name'] === 'android.permission.SCHEDULE_EXACT_ALARM')) {
      permissions.push({ $: { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM' } });
    }
    if (!permissions.some((item) => item.$?.['android:name'] === 'android.permission.ACCESS_NOTIFICATION_POLICY')) {
      permissions.push({ $: { 'android:name': 'android.permission.ACCESS_NOTIFICATION_POLICY' } });
    }
    manifest.manifest['uses-permission'] = permissions;
    manifest.manifest.queries = manifest.manifest.queries ?? [];
    const addQueryIntent = (categoryName) => {
      const hasIntent = manifest.manifest.queries.some((query) =>
        query.intent?.some((intent) =>
          intent.action?.some((action) => action.$?.['android:name'] === 'android.intent.action.MAIN') &&
          intent.category?.some((category) => category.$?.['android:name'] === categoryName),
        ),
      );
      if (!hasIntent) {
        const queryIntent = {
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [{ $: { 'android:name': categoryName } }],
        };
        if (manifest.manifest.queries.length > 0 && Array.isArray(manifest.manifest.queries[0].intent)) {
          manifest.manifest.queries[0].intent.push(queryIntent);
        } else {
          manifest.manifest.queries.push({ intent: [queryIntent] });
        }
      }
    };
    addQueryIntent('android.intent.category.LAUNCHER');
    addQueryIntent('android.intent.category.HOME');
    const application = manifest.manifest.application?.[0];
    if (!application) return mod;
    application.service = application.service ?? [];
    addUnique(application.service, {
        $: { 'android:name': '.FocusLockAccessibilityService', 'android:exported': 'true', 'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE' },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.accessibilityservice.AccessibilityService' } }] }],
        'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/focus_lock_service' } }],
      }, '.FocusLockAccessibilityService');
    addUnique(application.service, {
      $: { 'android:name': '.vpn.FocusInternetVpnService', 'android:exported': 'false', 'android:foregroundServiceType': 'specialUse', 'android:permission': 'android.permission.BIND_VPN_SERVICE' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.net.VpnService' } }] }],
      property: [{ $: { 'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE', 'android:value': 'Local per-app internet blocking during Study Sakha focus control' } }],
    }, '.vpn.FocusInternetVpnService');
    addUnique(application.service, {
      $: { 'android:name': '.StudySakhaNotificationListener', 'android:label': 'Study Sakha Notification Access', 'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE', 'android:exported': 'true' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }] }],
    }, '.StudySakhaNotificationListener');
    addUnique(application.service, {
      $: { 'android:name': '.admin.FocusAccessibilityGuard', 'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE', 'android:exported': 'false' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.accessibilityservice.AccessibilityService' } }] }],
      'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/accessibility_service_config' } }],
    }, '.admin.FocusAccessibilityGuard');
    addUnique(application.service, {
      $: { 'android:name': '.admin.UsageWatchdogService', 'android:exported': 'false', 'android:foregroundServiceType': 'specialUse' },
      property: [{ $: { 'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE', 'android:value': 'Study Sakha focus and uninstall protection monitor' } }],
    }, '.admin.UsageWatchdogService');
    application.activity = application.activity ?? [];
    addUnique(application.activity, {
      $: { 'android:name': '.admin.TamperLockOverlayActivity', 'android:exported': 'true', 'android:excludeFromRecents': 'true', 'android:launchMode': 'singleInstance' },
      'intent-filter': [{ action: [{ $: { 'android:name': `${manifest.manifest.$?.package || 'com.anonymous.agonpreview'}.ACTION_SHOW_TAMPER_LOCK` } }] }],
    }, '.admin.TamperLockOverlayActivity');
    addUnique(application.activity ??= [], {
      $: {
        'android:name': '.FocusLockBlockingActivity',
        'android:exported': 'false',
        'android:excludeFromRecents': 'true',
        'android:launchMode': 'singleInstance',
        'android:taskAffinity': '',
      },
    }, '.FocusLockBlockingActivity');
    addUnique(application.receiver ??= [], {
      $: { 'android:name': '.FocusLockAlarm$Receiver', 'android:exported': 'false' },
    }, '.FocusLockAlarm$Receiver');
    addUnique(application.receiver ??= [], {
      $: { 'android:name': '.schedule.NormalScheduleAlarmReceiver', 'android:exported': 'false' },
    }, '.schedule.NormalScheduleAlarmReceiver');
    const receivers = application.receiver ?? [];
    addUnique(receivers, {
        $: { 'android:name': '.FocusLockBootReceiver', 'android:enabled': 'true', 'android:exported': 'true' },
        'intent-filter': [{ action: [
          { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
          { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
          { $: { 'android:name': 'android.intent.action.TIME_SET' } },
          { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
        ] }],
      }, '.FocusLockBootReceiver');
    // SCREEN_ON/OFF are delivered only to context-registered receivers.
    // Remove any legacy manifest declaration; the accessibility service owns
    // one dynamically registered receiver for its own lifecycle.
    application.receiver = (application.receiver ?? []).filter(
      (receiver) => receiver.$?.['android:name'] !== '.FocusLockScreenStateReceiver',
    );
    addUnique(application.receiver ?? [], {
      $: { 'android:name': '.admin.StudySakhaAdminReceiver', 'android:permission': 'android.permission.BIND_DEVICE_ADMIN', 'android:exported': 'true' },
      'meta-data': [{ $: { 'android:name': 'android.app.device_admin', 'android:resource': '@xml/device_admin' } }],
      'intent-filter': [{ action: [
        { $: { 'android:name': 'android.app.action.DEVICE_ADMIN_ENABLED' } },
        { $: { 'android:name': 'android.app.action.DEVICE_ADMIN_DISABLE_REQUESTED' } },
      ] }],
    }, '.admin.StudySakhaAdminReceiver');
    addUnique(receivers, {
      $: { 'android:name': '.admin.BootCompletedReceiver', 'android:exported': 'true' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } }] }],
    }, '.admin.BootCompletedReceiver');
    application.receiver = receivers;
    return mod;
  });
};
