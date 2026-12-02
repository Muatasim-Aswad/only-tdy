import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('workbox-core', () => ({
  clientsClaim: vi.fn(),
  setCacheNameDetails: vi.fn(),
}));
vi.mock('workbox-precaching', () => ({
  cleanupOutdatedCaches: vi.fn(),
  createHandlerBoundToURL: vi.fn(),
  precacheAndRoute: vi.fn(),
}));
vi.mock('workbox-routing', () => ({
  NavigationRoute: vi.fn(function (handler: unknown) {
    return { handler };
  }),
  registerRoute: vi.fn(),
}));

type Listener = (event: unknown) => void;
const listeners = new Map<string, Listener>();
const origin = 'https://app.example.test';
const showNotification = vi.fn().mockResolvedValue(undefined);
const matchAll = vi.fn();
const openWindow = vi.fn();

beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  listeners.clear();
  vi.stubGlobal('self', {
    __WB_MANIFEST: [],
    location: { origin },
    navigator: { language: 'en-GB' },
    registration: { showNotification },
    clients: { matchAll, openWindow },
    addEventListener: (name: string, handler: Listener) =>
      listeners.set(name, handler),
  });
  await import('./sw.ts');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function dispatch(name: string, details: object) {
  const listener = listeners.get(name);
  if (!listener) throw new Error(`Missing worker listener for ${name}.`);
  const waitUntil = vi.fn<(result: Promise<unknown>) => void>();
  listener({ ...details, waitUntil });
  expect(waitUntil).toHaveBeenCalledOnce();
  await waitUntil.mock.calls[0]?.[0];
}

describe('device notifications', () => {
  it('displays generic copy and maps Tududi task links into this app', async () => {
    await dispatch('push', {
      data: {
        json: () => ({
          url: '/task/fixture%20task',
          tag: 'reminder:fixture',
          title: 'Private task title',
          body: 'Private task content',
        }),
      },
    });
    expect(showNotification).toHaveBeenCalledWith(
      'only-tdy',
      expect.objectContaining({
        body: 'Task reminder',
        tag: 'only-tdy:reminder:fixture',
        data: { href: '/only-tdy/task-view/fixture%20task' },
      }),
    );
  });

  it('opens a task view without navigating an open editor', async () => {
    const focusEditor = vi.fn();
    matchAll.mockResolvedValue([
      { url: `${origin}/only-tdy/task/fixture`, focus: focusEditor },
    ]);
    const close = vi.fn();
    await dispatch('notificationclick', {
      notification: { close, data: { href: '/only-tdy/task-view/fixture' } },
    });
    expect(close).toHaveBeenCalledOnce();
    expect(focusEditor).not.toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledWith(
      `${origin}/only-tdy/task-view/fixture`,
    );
  });

  it('falls back to the app home for a foreign destination', async () => {
    await dispatch('push', {
      data: { json: () => ({ url: 'https://external.example.test/task/id' }) },
    });
    expect(showNotification).toHaveBeenCalledWith(
      'only-tdy',
      expect.objectContaining({
        body: 'You have a notification',
        data: { href: '/only-tdy/' },
      }),
    );
  });
});
