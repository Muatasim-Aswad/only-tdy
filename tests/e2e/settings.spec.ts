import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  FIXTURE_NOW,
  GUIDANCE_COMPLETE,
  installApi,
  type RawTask,
} from './fixtures.ts';

const DEFAULTS = {
  theme: 'system',
  autoDuePromotion: true,
  datedBacklog: 'always',
  daysBeforeDue: 1,
  editorLayout: 'full',
  guidance: GUIDANCE_COMPLETE,
  guidanceTips: true,
  completionSound: false,
  locale: 'en',
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(FIXTURE_NOW));
  await installApi(page);
});

test('applies and persists a pointer-selected theme, then returns to system', async ({
  page,
}) => {
  await page.goto('/only-tdy/settings');
  const theme = page.getByRole('combobox', { name: 'Theme', exact: true });
  const document = page.locator('html');
  await expect(theme).toHaveValue('system');
  await expect(document).not.toHaveAttribute('data-theme');
  for (const name of [
    'Theme',
    'Move due tasks to Today',
    'Show dated tasks in Backlog',
  ]) {
    expect(
      await page
        .getByRole('combobox', { name, exact: true })
        .evaluate((node) => getComputedStyle(node).textAlign),
    ).toBe('start');
  }
  expect(
    await theme.evaluate((node) => getComputedStyle(node).appearance),
  ).toBe('base-select');
  await theme.selectOption('light');
  await expect(document).toHaveAttribute('data-theme', 'light');
  await theme.click();
  await page.getByRole('option', { name: 'Dark', exact: true }).click();
  await expect(theme).toHaveValue('dark');
  await expect(document).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await page.reload();
  await expect(document).toHaveAttribute('data-theme', 'dark');
  await expect(theme).toHaveValue('dark');
  await theme.selectOption('system');
  await expect(document).not.toHaveAttribute('data-theme');
});

test('keeps explanations behind keyboard-accessible help and status in the header', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/only-tdy/settings');
  await expect(
    page.getByRole('link', { name: 'Back', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Your preferences, across devices.')).toHaveCount(
    0,
  );
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  const help = page.getByRole('button', {
    name: 'About dated tasks in Backlog',
  });
  await help.hover();
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tooltip')).toContainText(
    'Hidden tasks remain available in All.',
  );
  const box = await page.getByRole('tooltip').boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(help).toBeFocused();
  const reset = page.getByRole('button', { name: 'Reset settings' });
  const restingColor = await reset.evaluate(
    (node) => getComputedStyle(node).color,
  );
  await reset.focus();
  await expect(reset).toBeFocused();
  expect(await reset.evaluate((node) => getComputedStyle(node).color)).toBe(
    restingColor,
  );
  expect(
    await reset.evaluate((node) => getComputedStyle(node).textDecorationLine),
  ).toBe('underline');
  await help.focus();
  await reset.hover();
  expect(await reset.evaluate((node) => getComputedStyle(node).color)).toBe(
    restingColor,
  );
  expect(
    await reset.evaluate((node) => getComputedStyle(node).textDecorationLine),
  ).toBe('underline');
  const status = await page.locator('header').getByRole('status').boundingBox();
  const back = await page
    .getByRole('link', { name: 'Back', exact: true })
    .boundingBox();
  expect(Math.abs((status?.y ?? 0) - (back?.y ?? 0))).toBeLessThan(20);
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await expect(
    page.getByRole('combobox', {
      name: 'Show dated tasks in Backlog',
      exact: true,
    }),
  ).toHaveValue('always');
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (violation) =>
        violation.impact === 'serious' || violation.impact === 'critical',
    ),
  ).toEqual([]);
});

test('filters dated Backlog rows and counts while keeping All and explicit hide dates intact', async ({
  page,
}) => {
  const row = (
    uid: string,
    due_date?: string,
    defer_until?: string,
  ): RawTask & { due_date?: string } => ({
    uid,
    name: uid,
    original_name: uid,
    status: 0,
    priority: 0,
    tags: [],
    ...(due_date === undefined ? {} : { due_date }),
    ...(defer_until === undefined ? {} : { defer_until }),
  });
  const tasks = [
    row('Undated'),
    row('Due today', '2026-10-20'),
    row('Due tomorrow', '2026-10-21'),
    row('Due later', '2026-10-25'),
    row('Explicitly released', '2026-11-30', '2026-10-20'),
    row('Explicitly hidden', '2026-10-21', '2026-10-21'),
  ];
  await installApi(page, {
    today: [],
    backlog: tasks,
    all: tasks,
    searchResults: tasks,
  });
  let settings: Record<string, unknown> = {
    onlyTdy: { ...DEFAULTS, autoDuePromotion: false },
  };
  await page.route('**/api/profile', async (route) => {
    if (route.request().method() === 'PATCH')
      settings = (
        route.request().postDataJSON() as {
          ui_settings: Record<string, unknown>;
        }
      ).ui_settings;
    await route.fulfill({
      json: {
        uid: 'user-settings',
        timezone: 'Europe/Amsterdam',
        ui_settings: settings,
      },
    });
  });
  await page.goto('/only-tdy/settings');
  await page
    .getByRole('combobox', { name: 'Show dated tasks in Backlog', exact: true })
    .selectOption('before');
  await expect(
    page.getByRole('spinbutton', { name: 'Days before due' }),
  ).toHaveValue('1');
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await page.goto('/only-tdy/backlog');
  await expect(
    page.getByRole('link', { name: 'Due tomorrow', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Due later', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Explicitly released', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Explicitly hidden', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Plan from Backlog (4)' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'All tasks', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Due later', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Explicitly hidden', exact: true }),
  ).toBeVisible();
  await page.goto('/only-tdy/settings');
  await page
    .getByRole('combobox', { name: 'Show dated tasks in Backlog', exact: true })
    .selectOption('due');
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await page.goto('/only-tdy/backlog');
  await expect(
    page.getByRole('link', { name: 'Due today', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Due tomorrow', exact: true }),
  ).toHaveCount(0);
});

test('recovers a missing server namespace and retries only pending local changes', async ({
  page,
}) => {
  let failWrites = false;
  let uiSettings: Record<string, unknown> = {
    project: { details: { showMetrics: false } },
    onlyTdy: { ...DEFAULTS },
  };
  await page.route('**/api/profile', async (route) => {
    if (route.request().method() === 'PATCH') {
      if (failWrites) {
        await route.fulfill({ status: 503, json: { error: 'Unavailable' } });
        return;
      }
      uiSettings = (
        route.request().postDataJSON() as {
          ui_settings: Record<string, unknown>;
        }
      ).ui_settings;
    }
    await route.fulfill({
      json: {
        uid: 'user-settings',
        timezone: 'Europe/Amsterdam',
        ui_settings: uiSettings,
      },
    });
  });
  await page.goto('/only-tdy/settings');
  failWrites = true;
  await page
    .getByRole('combobox', { name: 'Show dated tasks in Backlog', exact: true })
    .selectOption('before');
  await expect(page.locator('header').getByRole('status')).toHaveText(
    'Not synced',
  );
  await page.reload();
  await expect(
    page.getByRole('combobox', {
      name: 'Show dated tasks in Backlog',
      exact: true,
    }),
  ).toHaveValue('before');
  await expect(page.locator('header').getByRole('status')).toHaveText(
    'Not synced',
  );
  uiSettings = {
    ...uiSettings,
    onlyTdy: { ...DEFAULTS, theme: 'dark', daysBeforeDue: 5 },
  };
  failWrites = false;
  await page.getByRole('button', { name: 'Retry sync' }).click();
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await expect(
    page.getByRole('combobox', { name: 'Theme', exact: true }),
  ).toHaveValue('dark');
  await expect(
    page.getByRole('spinbutton', { name: 'Days before due' }),
  ).toHaveValue('5');
  expect(uiSettings.project).toEqual({ details: { showMetrics: false } });
  delete uiSettings.onlyTdy;
  await page.reload();
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  expect(uiSettings.onlyTdy).toEqual({
    ...DEFAULTS,
    theme: 'dark',
    datedBacklog: 'before',
    daysBeforeDue: 5,
  });
  await page.getByRole('button', { name: 'Reset settings' }).click();
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  expect(uiSettings.onlyTdy).toEqual(DEFAULTS);
});

test('uses the form back link without a footer and returns to the source list', async ({
  page,
}) => {
  await page.goto('/only-tdy/backlog');
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const back = page.getByRole('link', {
    name: 'Back',
    exact: true,
  });
  await expect(back).toHaveAttribute('href', '/only-tdy/backlog');
  await expect(page.locator('.focus-footer')).toHaveCount(0);
  await page.reload();
  await back.click();
  await expect(page).toHaveURL(/\/only-tdy\/backlog$/);
  await page.goto('/only-tdy/settings');
  await expect(back).toHaveAttribute('href', '/only-tdy/');
  await back.click();
  await expect(page).toHaveURL(/\/only-tdy\/$/);
});

test('fits the unlabelled day count before its dropdown and grows with the digits', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/only-tdy/settings');
  const dated = page.getByRole('combobox', {
    name: 'Show dated tasks in Backlog',
    exact: true,
  });
  await dated.selectOption('before');
  await expect(dated.locator('option:checked')).toHaveText('day before due');
  const days = page.getByRole('spinbutton', { name: 'Days before due' });
  await expect(days).toHaveValue('1');
  await expect(page.getByText('Days before due', { exact: true })).toHaveCount(
    0,
  );
  const single = await days.boundingBox();
  await days.fill('365000');
  const multiple = await days.boundingBox();
  const dropdown = await dated.boundingBox();
  if (single === null || multiple === null || dropdown === null)
    throw new Error('The days input and dropdown must be visible.');
  expect(multiple.width).toBeGreaterThan(single.width);
  expect(multiple.x + multiple.width).toBeLessThan(dropdown.x);
  expect(
    Math.abs(
      multiple.y + multiple.height / 2 - dropdown.y - dropdown.height / 2,
    ),
  ).toBeLessThan(2);
  expect(dropdown.x + dropdown.width).toBeLessThanOrEqual(320);
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await days.fill('0');
  await expect(page.locator('header').getByRole('status')).toHaveText(
    'Not saved',
  );
  await expect(days).toHaveAttribute('aria-invalid', 'true');
});

test('enables contextual tips by default and saves the Settings switch', async ({
  page,
}) => {
  await page.goto('/only-tdy/settings');
  const tips = page.getByRole('switch', {
    name: 'Tips as you go',
    exact: true,
  });
  await expect(tips).toHaveAttribute('aria-checked', 'true');
  await tips.click();
  await expect(tips).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await page.reload();
  await expect(tips).toHaveAttribute('aria-checked', 'false');
  await tips.click();
  await expect(page.locator('header').getByRole('status')).toHaveText('Saved');
  await page.reload();
  await expect(tips).toHaveAttribute('aria-checked', 'true');
});

test('enrolls and removes this device without resetting account alert choices', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let subscribed = false;
    const subscription = {
      endpoint: 'https://push.example.test/device',
      options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer },
      toJSON: () => ({ endpoint: 'https://push.example.test/device' }),
      unsubscribe: () => {
        subscribed = false;
        return Promise.resolve(true);
      },
    };
    Object.defineProperty(Notification, 'permission', {
      get: () => 'granted',
    });
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', {
      value: () =>
        Promise.resolve({
          scope: new URL('/only-tdy/', location.origin).href,
          active: {},
          pushManager: {
            getSubscription: () =>
              Promise.resolve(subscribed ? subscription : null),
            subscribe: () => {
              subscribed = true;
              return Promise.resolve(subscription);
            },
          },
          getNotifications: () => Promise.resolve([]),
        }),
    });
  });
  await page.route('**/api/push/config', (route) =>
    route.fulfill({ json: { publicKey: 'AQID', enabled: true } }),
  );
  const deviceWrites: { method: string; body: unknown }[] = [];
  await page.route('**/api/push/subscriptions', async (route) => {
    deviceWrites.push({
      method: route.request().method(),
      body: route.request().postDataJSON() as unknown,
    });
    await route.fulfill({ json: {} });
  });
  let channels = {
    dueTasks: { inApp: true, telegram: true, push: false },
    taskReminders: { inApp: false, telegram: false, push: false },
  };
  await page.route('**/api/profile', async (route) => {
    if (route.request().method() === 'PATCH') {
      const { notification_preferences } = route.request().postDataJSON() as {
        notification_preferences?: typeof channels;
      };
      if (notification_preferences !== undefined)
        channels = notification_preferences;
    }
    await route.fulfill({
      json: {
        uid: 'user-e2e',
        timezone: 'Europe/Amsterdam',
        ui_settings: { onlyTdy: DEFAULTS },
        notification_preferences: channels,
      },
    });
  });

  await page.goto('/only-tdy/settings');
  const on = page.getByRole('button', { name: 'Turn on', exact: true });
  const off = page.getByRole('button', { name: 'Turn off', exact: true });
  const reminders = page.getByRole('switch', { name: 'Task reminders' });
  await expect(on).toBeVisible();
  await expect(reminders).toHaveAttribute('aria-checked', 'false');
  expect(deviceWrites).toHaveLength(0);
  await on.click();
  await expect(off).toBeVisible();
  await expect(reminders).toHaveAttribute('aria-checked', 'false');
  await reminders.click();
  await expect(reminders).toHaveAttribute('aria-checked', 'true');
  expect(channels).toEqual({
    dueTasks: { inApp: true, telegram: true, push: false },
    taskReminders: { inApp: true, telegram: false, push: true },
  });
  await off.click();
  await expect(on).toBeVisible();
  await expect(reminders).toHaveAttribute('aria-checked', 'true');
  expect(deviceWrites).toEqual([
    { method: 'POST', body: { endpoint: 'https://push.example.test/device' } },
    {
      method: 'DELETE',
      body: { endpoint: 'https://push.example.test/device' },
    },
  ]);
});
