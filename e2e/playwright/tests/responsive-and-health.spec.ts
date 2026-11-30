import { test, expect, installMockSupabaseAuth } from '../fixtures/test-fixtures';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

test.describe('Responsive Layouts, Health API & Console Hygiene (Expo Web)', () => {
  for (const vp of VIEWPORTS) {
    test(`renders SignIn cleanly without horizontal overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
      signInPage,
      errorTracker,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await signInPage.goto();
      await expect(signInPage.signInButton).toBeVisible();
      await expect(signInPage.createAccountLink).toBeVisible();
      await signInPage.assertNoHorizontalOverflow();
      expect(errorTracker.unexpectedConsoleErrors).toEqual([]);
    });
  }

  test('serves backend /api/health and /api/audio-catalog endpoints cleanly', async ({ request }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.ok()).toBeTruthy();
    const health = await healthRes.json();
    expect(health.status).toBe('ok');

    const audioRes = await request.get('/api/audio-catalog');
    expect(audioRes.ok()).toBeTruthy();
    const catalog = await audioRes.json();
    expect(Array.isArray(catalog)).toBeTruthy();
    expect(catalog.length).toBeGreaterThanOrEqual(2);
  });

  test('keeps Profile Statistics cards equal-width across phone, tablet, and desktop viewports', async ({
    page,
    signInPage,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await installMockSupabaseAuth(page);
    await signInPage.goto();
    await signInPage.signIn('e2e-aspirant@studysakha.local', 'MockPass123!');
    await page.goto('/profile');
    await page.getByText('Statistics', { exact: true }).last().click();

    const grid = page.getByTestId('profile-stats-kpi-grid');
    await expect(grid).toBeVisible();

    for (const width of [320, 360, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });

      const layout = await page.evaluate(() => {
        const gridElement = document.querySelector<HTMLElement>(
          '[data-testid="profile-stats-kpi-grid"]',
        );
        if (!gridElement) throw new Error('Profile Statistics grid is missing');

        const gridRect = gridElement.getBoundingClientRect();
        const rows = Array.from(gridElement.children) as HTMLElement[];
        return {
          viewportWidth: window.innerWidth,
          grid: {
            left: gridRect.left,
            right: gridRect.right,
            width: gridRect.width,
            clientWidth: gridElement.clientWidth,
            scrollWidth: gridElement.scrollWidth,
          },
          rows: rows.map((row) => {
            const rowRect = row.getBoundingClientRect();
            return {
              width: rowRect.width,
              cards: Array.from(row.children).map((card) => {
                const cardRect = card.getBoundingClientRect();
                return { left: cardRect.left, right: cardRect.right, width: cardRect.width };
              }),
            };
          }),
        };
      });

      expect(layout.grid.scrollWidth).toBeLessThanOrEqual(layout.grid.clientWidth + 1);
      expect(layout.grid.left).toBeGreaterThanOrEqual(0);
      expect(layout.grid.right).toBeLessThanOrEqual(layout.viewportWidth);
      expect(layout.rows).toHaveLength(2);

      const firstCardWidth = layout.rows[0].cards[0].width;
      for (const row of layout.rows) {
        expect(Math.abs(row.width - layout.grid.width)).toBeLessThan(1);
        expect(row.cards).toHaveLength(2);
        expect(Math.abs(row.cards[0].width - row.cards[1].width)).toBeLessThan(1);
        expect(Math.abs(row.cards[0].width - firstCardWidth)).toBeLessThan(1);
      }
    }
  });

  test('reflows Focus Lock Discipline Controls without narrow cards or overflow', async ({
    page,
    signInPage,
  }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await installMockSupabaseAuth(page);
    await signInPage.goto();
    await signInPage.signIn('e2e-aspirant@studysakha.local', 'MockPass123!');
    await page.goto('/focus/lock');

    const grid = page.getByTestId('focus-lock-discipline-grid');
    await expect(grid).toBeVisible();
    const titles = ['Blocking Modes', 'App Selection', 'Strict Mode', 'Focus Analytics', 'Web & Shorts'];

    for (const width of [320, 500, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => grid.evaluate((element) => {
        const gridWidth = element.getBoundingClientRect().width;
        const columns = gridWidth >= 640 ? 5 : gridWidth >= 250 ? 2 : 1;
        const expectedCardWidth = (gridWidth - 10 * (columns - 1)) / columns;
        return Array.from(element.children).every((card) =>
          Math.abs(card.getBoundingClientRect().width - expectedCardWidth) < 1,
        );
      })).toBe(true);

      const layout = await grid.evaluate((element) => {
        const gridRect = element.getBoundingClientRect();
        const cards = Array.from(element.children) as HTMLElement[];
        const cardRects = cards.map((card) => card.getBoundingClientRect());
        return {
          gridWidth: gridRect.width,
          gridClientWidth: element.clientWidth,
          gridScrollWidth: element.scrollWidth,
          cards: cardRects.map(({ x, y, width: cardWidth }) => ({ x, y, width: cardWidth })),
        };
      });

      expect(layout.cards).toHaveLength(5);
      expect(layout.gridScrollWidth).toBeLessThanOrEqual(layout.gridClientWidth + 1);
      expect(Math.min(...layout.cards.map((card) => card.width))).toBeGreaterThanOrEqual(119);
      expect(Math.max(...layout.cards.map((card) => card.width)) - Math.min(...layout.cards.map((card) => card.width)))
        .toBeLessThan(1);

      const expectedColumns = layout.gridWidth >= 640 ? 5 : layout.gridWidth >= 250 ? 2 : 1;
      const firstRowY = layout.cards[0].y;
      if (width >= 768) expect(expectedColumns).toBe(5);
      else expect(expectedColumns).toBe(2);
      expect(layout.cards.filter((card) => Math.abs(card.y - firstRowY) < 1)).toHaveLength(expectedColumns);

      for (const title of titles) {
        const wrapping = await grid.getByText(title, { exact: true }).evaluate((element) => ({
          wordBreak: getComputedStyle(element).wordBreak,
          width: element.getBoundingClientRect().width,
        }));
        expect(wrapping.width).toBeGreaterThan(0);
        expect(wrapping.wordBreak).not.toBe('break-all');
      }

      const documentWidth = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(documentWidth.scrollWidth).toBeLessThanOrEqual(documentWidth.clientWidth + 2);

      if ([320, 500, 768, 1280].includes(width)) {
        await grid.screenshot({
          path: testInfo.outputPath(`discipline-controls-${width}.png`),
          animations: 'disabled',
        });
      }
    }
  });
});
