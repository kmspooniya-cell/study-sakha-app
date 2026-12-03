import { test, expect, installMockSupabaseAuth } from '../fixtures/test-fixtures';

test.describe('Dashboard (Expo Web)', () => {
  test('keeps persisted null alarm collections from crashing the editor', async ({
    page,
    signInPage,
    errorTracker,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('@study_sakha_alarm_module_v1', JSON.stringify({
        alarms: [{
          id: 'alarm-null-days',
          hour: 6,
          minute: 30,
          title: 'Persisted test alarm',
          description: '',
          category: 'study',
          days: null,
          missions: null,
          enabled: true,
          skippedOnce: false,
          soundId: 'default',
          volume: 70,
          gradualVolume: false,
          vibration: true,
          vibrationPattern: 'Pulse',
          snoozeEnabled: true,
          snoozeDuration: 5,
          maxSnooze: 3,
          antiSnooze: false,
          smartWakeup: false,
          smartWindow: 30,
          heavySleeper: false,
          missionDifficulty: 'Medium',
          missionCount: 1,
          randomMission: false,
          missionBeforeSnooze: false,
          motivationalMsg: '',
          spokenMessage: false,
          flashAlert: false,
          preventAccidental: false,
          holidayExclusion: false,
          linkedModule: 'planner',
          specificDate: '',
        }],
      }));
    });
    await installMockSupabaseAuth(page);
    await signInPage.goto();
    await signInPage.signIn('e2e-aspirant@studysakha.local', 'MockPass123!');
    await expect(page.getByText('Good morning,', { exact: false })).toBeVisible();

    await page.getByRole('button', { name: /Alarm/ }).last().click();
    await page.getByRole('button', { name: 'Edit Persisted test alarm' }).click();
    await expect(page.getByText('TIME SELECTION', { exact: true })).toBeVisible();
    expect(errorTracker.pageErrors).toEqual([]);
    expect(errorTracker.unexpectedConsoleErrors).toEqual([]);
  });

  test('renders hero card, daily goal progress, and opens Focus Session Setup modal', async ({
    authenticate,
    dashboardPage,
    focusPage,
    page,
    errorTracker,
  }) => {
    await authenticate();
    await dashboardPage.waitForLoaded();

    await expect(dashboardPage.missionBadge).toBeVisible();
    await expect(dashboardPage.resumeLearningButton).toBeVisible();
    await expect(dashboardPage.addTaskAction).toBeVisible();
    await expect(dashboardPage.focusLockAction).toBeVisible();
    await expect(dashboardPage.focusTimerAction).toBeVisible();

    await dashboardPage.openFocusSetup();
    await expect(focusPage.continueButton).toBeVisible();

    await page.getByRole('button', { name: 'Close focus session setup' }).click();
    await expect(focusPage.setupTitle).toBeHidden();
    expect(errorTracker.unexpectedConsoleErrors).toEqual([]);
  });
});
