import { expect, test, type Page } from '@playwright/test';

import { installApi } from '../e2e/fixtures.ts';

async function openAt(
  page: Page,
  path: string,
  width: number,
  colorScheme: 'light' | 'dark',
) {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme });
  await page.goto(`/only-tdy/${path}`);
}

for (const [width, scheme] of [
  [320, 'light'],
  [1440, 'dark'],
] as const) {
  test(`Today fits the ${String(width)}px ${scheme} layout`, async ({
    page,
  }) => {
    await installApi(page);
    await openAt(page, '', width, scheme);
    await expect(page.getByText('Send the invoice')).toBeVisible();
    await expect(page).toHaveScreenshot(
      `today-${String(width)}-${scheme}.png`,
      {
        fullPage: true,
      },
    );
  });
}

test('shows the sticky Backlog selection on a phone', async ({ page }) => {
  await installApi(page);
  await openAt(page, 'backlog', 390, 'light');
  await page
    .getByRole('button', { name: 'Add “Replace the hallway bulb” to Today' })
    .click();
  await expect(page.getByText('1 selected')).toBeVisible();
  await expect(page).toHaveScreenshot('backlog-chosen-390-light.png', {
    fullPage: true,
  });
});

test('keeps task controls distinguishable in forced colors', async ({
  page,
}) => {
  await installApi(page);
  await page.emulateMedia({ forcedColors: 'active' });
  await openAt(page, '', 320, 'light');
  await expect(page.getByText('Send the invoice')).toBeVisible();
  await expect(page).toHaveScreenshot('forced-colors-320-light.png', {
    fullPage: true,
  });
});

test('keeps Today readable at 200 percent zoom', async ({ page }) => {
  await installApi(page);
  await openAt(page, '', 1440, 'light');
  await expect(page.getByText('Send the invoice')).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.style.zoom = '2';
  });
  await expect(page).toHaveScreenshot('zoom-200-1440-light.png');
});

test('shows the last task above the phone navigation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ colorScheme: 'light' });
  const today = Array.from({ length: 40 }, (_unused, index) => ({
    uid: `task-${String(index)}`,
    name: `Task number ${String(index)}`,
    original_name: `Task number ${String(index)}`,
    status: 1,
    priority: 0,
    tags: [],
  }));
  await installApi(page, { today, backlog: [] });
  await page.goto('/only-tdy/');
  await expect(page.getByText('Task number 39')).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect(page).toHaveScreenshot('phone-nav-long-end-320-light.png');
});

test('distinguishes priority and neutral badges in dark mode', async ({
  page,
}) => {
  await installApi(page);
  await openAt(page, 'all', 320, 'dark');
  await expect(
    page.getByRole('link', { name: 'File the tax return' }),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: 'High priority' })).toBeVisible();
  await expect(page).toHaveScreenshot('all-320-dark.png', { fullPage: true });
});

for (const [width, scheme] of [
  [320, 'light'],
  [1440, 'dark'],
] as const) {
  test(`Settings fits the ${String(width)}px ${scheme} layout`, async ({
    page,
  }) => {
    await installApi(page);
    await openAt(page, 'settings', width, scheme);
    await page
      .getByRole('combobox', {
        name: 'Show dated tasks in Backlog',
        exact: true,
      })
      .selectOption('before');
    await expect(page.locator('header').getByRole('status')).toHaveText(
      'Saved',
    );
    const days = page.getByRole('spinbutton', { name: 'Days before due' });
    await days.fill('1');
    await days.blur();
    await expect(page).toHaveScreenshot(
      `settings-${String(width)}-${scheme}.png`,
      {
        fullPage: true,
      },
    );
  });
}

test('shows the styled native theme picker within the phone viewport', async ({
  page,
}) => {
  await installApi(page);
  await openAt(page, 'settings', 390, 'light');
  await page
    .getByRole('combobox', { name: 'Show dated tasks in Backlog', exact: true })
    .selectOption('before');
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  const theme = page.getByRole('combobox', { name: 'Theme', exact: true });
  await theme.click();
  await expect(
    theme.getByRole('option', { name: 'Dark', exact: true }),
  ).toBeVisible();
  await page.mouse.move(0, 0);
  const clip = await theme.locator('option').evaluateAll((options) => {
    const rectangles = options.map((option) => option.getBoundingClientRect());
    const x = Math.ceil(Math.min(...rectangles.map((rect) => rect.left)));
    const y = Math.ceil(Math.min(...rectangles.map((rect) => rect.top)));
    return {
      x,
      y,
      width: Math.floor(Math.max(...rectangles.map((rect) => rect.right))) - x,
      height:
        Math.floor(Math.max(...rectangles.map((rect) => rect.bottom))) - y,
    };
  });
  expect(clip.x).toBeGreaterThanOrEqual(0);
  expect(clip.x + clip.width).toBeLessThanOrEqual(390);
  expect(clip.y).toBeGreaterThanOrEqual(0);
  expect(clip.y + clip.height).toBeLessThanOrEqual(900);
  await expect(page).toHaveScreenshot('settings-theme-390-light.png', { clip });
});
