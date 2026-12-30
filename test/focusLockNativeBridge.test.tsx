import { describe, expect, it } from '@jest/globals';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const templatePath = path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt');
const generatedPath = path.join(root, 'android/app/src/main/java/com/anonymous/agonpreview/FocusLockModule.kt');
const wrapperPath = path.join(root, 'lib/focusLockNative.ts');

describe('Focus Lock native bridge contract', () => {
  it('exposes updateActiveSessionApps as a class-level React Native method with matching arguments', () => {
    const source = fs.readFileSync(templatePath, 'utf8');
    const wrapper = fs.readFileSync(wrapperPath, 'utf8');

    expect(source).toMatch(/^  @ReactMethod\s*\n  fun updateActiveSessionApps\(config: ReadableMap, promise: Promise\) \{/m);
    expect(source.match(/fun updateActiveSessionApps\(/g)).toHaveLength(1);
    expect(wrapper).toMatch(/updateActiveSessionApps\?\(config: \{\s*strategy: 'block' \| 'allow';\s*packageIds: string\[\];\s*allowedPackageIds\?: string\[\];\s*\}\): Promise<NativeBlockingSession>/);
  });

  it('keeps the generated Android module synchronized with its config-plugin template', () => {
    expect(fs.readFileSync(generatedPath, 'utf8')).toBe(fs.readFileSync(templatePath, 'utf8'));
  });

  it('registers screen state dynamically from the accessibility service, not the manifest', () => {
    const service = fs.readFileSync(
      path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockAccessibilityService.kt'),
      'utf8',
    );
    const receiver = fs.readFileSync(
      path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockScreenStateReceiver.kt'),
      'utf8',
    );
    const plugin = fs.readFileSync(path.join(root, 'plugins/withFocusLock.js'), 'utf8');

    expect(service).toContain('registerReceiver(screenStateReceiver, filter, RECEIVER_EXPORTED)');
    expect(service).toContain('unregisterReceiver(screenStateReceiver)');
    expect(receiver).toContain('if (action == Intent.ACTION_SCREEN_ON)');
    expect(plugin).toContain("receiver.$?.['android:name'] !== '.FocusLockScreenStateReceiver'");
    expect(plugin).not.toContain("'android:name': 'android.intent.action.SCREEN_ON'");
  });
});
