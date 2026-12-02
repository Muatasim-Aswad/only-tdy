/// <reference lib="webworker" />

import { clientsClaim, setCacheNameDetails } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

import { CACHE_PREFIX, LEGACY_CACHE_PREFIX } from '../config/app.ts';
import { APP_BASE_PATH, LEGACY_BASE_PATH } from '../config/base-path.ts';
import { parseRoute, routePath } from '../config/routes.ts';

declare const self: ServiceWorkerGlobalScope & {
  readonly __WB_MANIFEST: readonly (PrecacheEntry | string)[];
};

interface PrecacheEntry {
  readonly url: string;
  readonly revision?: string | null;
}

setCacheNameDetails({ prefix: CACHE_PREFIX.replace(/-$/, '') });
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

/*
 * only-tdy now has more than one address, and only the shell is precached. A
 * task's own page is a navigation to a path the cache has never seen, so
 * without this a deep link would reach the network or nothing at all —
 * installed and offline, it would reach nothing. Every navigation below the
 * base is answered with the shell, which is exactly what the server does.
 */
registerRoute(
  new NavigationRoute(createHandlerBoundToURL(`${APP_BASE_PATH}index.html`), {
    allowlist: [new RegExp(`^${APP_BASE_PATH}`)],
    // The deployed build's record, opened by hand, must be the file itself.
    denylist: [/\/version\.json$/],
  }),
);

clientsClaim();

self.addEventListener('install', () => {
  void self.skipWaiting();
});

/*
 * A device that installed the app under its old name still has a worker at
 * the old scope and the old caches. That worker updates to this script; once
 * active it clears the old caches and steps aside, so the old address reaches
 * the network and the shell moves it to the new base.
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(retireLegacyInstall());
});

async function retireLegacyInstall(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(LEGACY_CACHE_PREFIX))
      .map((name) => caches.delete(name)),
  );
  if (new URL(self.registration.scope).pathname === LEGACY_BASE_PATH) {
    await self.registration.unregister();
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(event.request));
  }
});

const alertCopy = {
  en: {
    reminder: 'Task reminder',
    task_due_soon: 'A task is due soon',
    task_overdue: 'A task is overdue',
    generic: 'You have a notification',
  },
  ar: {
    reminder: 'تذكير بمهمة',
    task_due_soon: 'اقترب موعد مهمة',
    task_overdue: 'تأخر موعد مهمة',
    generic: 'لديك إشعار',
  },
};

function notificationPayload(event: PushEvent) {
  try {
    const data: unknown = event.data?.json();
    return typeof data === 'object' && data !== null ? data : {};
  } catch {
    return {};
  }
}

self.addEventListener('push', (event) => {
  const data = notificationPayload(event);
  const url = 'url' in data && typeof data.url === 'string' ? data.url : '';
  const tag = 'tag' in data && typeof data.tag === 'string' ? data.tag : '';
  const taskRoute = /^\/task\/[^/?#\\]+$/.test(url)
    ? parseRoute(`${APP_BASE_PATH}${url.slice(1)}`)
    : null;
  const href =
    taskRoute?.kind === 'task'
      ? routePath({ kind: 'task-view', uid: taskRoute.uid })
      : APP_BASE_PATH;
  const [kind] = tag.split(':');
  const locale = self.navigator.language.split('-')[0] === 'ar' ? 'ar' : 'en';
  const copy = alertCopy[locale];
  const body =
    kind === 'reminder' || kind === 'task_due_soon' || kind === 'task_overdue'
      ? copy[kind]
      : copy.generic;
  event.waitUntil(
    self.registration.showNotification('only-tdy', {
      body,
      lang: locale,
      dir: locale === 'ar' ? 'rtl' : 'ltr',
      icon: `${APP_BASE_PATH}icons/icon-192.png`,
      ...(tag === '' ? {} : { tag: `only-tdy:${tag}` }),
      data: { href },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data: unknown = event.notification.data;
  const href =
    typeof data === 'object' &&
    data !== null &&
    'href' in data &&
    typeof data.href === 'string'
      ? data.href
      : APP_BASE_PATH;
  const route = parseRoute(href);
  const url = new URL(
    route.kind === 'task-view' ? routePath(route) : APP_BASE_PATH,
    self.location.origin,
  ).href;
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const existing = clients.find((client) => client.url === url);
      // Keep an open editor and its draft in their own window.
      return existing ? existing.focus() : self.clients.openWindow(url);
    })(),
  );
});
