import { APP_BASE_PATH } from '../config/base-path.ts';
import { readBrowserStorage, writeBrowserStorage } from './browser-storage.ts';
import { sessionGeneration } from './session.ts';
import { createTududiClient } from './tududi-client.ts';
import { isObject } from './tududi-profile.ts';

const OWNER_KEY = 'only-tdy:push-account:v1';
const client = createTududiClient();
let queue: Promise<unknown> = Promise.resolve();

export type PushDeviceState =
  'on' | 'off' | 'blocked' | 'install' | 'unavailable';

function capability(): PushDeviceState {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && !matchMedia('(display-mode: standalone)').matches)
    return 'install';
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return 'unavailable';
  }
  return Notification.permission === 'denied' ? 'blocked' : 'off';
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;
  const worker = await navigator.serviceWorker.getRegistration(APP_BASE_PATH);
  return worker?.scope === new URL(APP_BASE_PATH, location.origin).href
    ? worker
    : undefined;
}

function deviceOperation<T>(action: () => Promise<T>): Promise<T> {
  const run = queue.then(() =>
    'locks' in navigator
      ? navigator.locks.request(OWNER_KEY, action)
      : action(),
  );
  queue = run.catch(() => undefined);
  return run;
}

export async function readPushDevice(
  account: string,
): Promise<PushDeviceState> {
  const supported = capability();
  if (supported !== 'off') return supported;
  const worker = await registration();
  if (!worker) return 'unavailable';
  return readBrowserStorage(OWNER_KEY) === account &&
    Notification.permission === 'granted' &&
    (await worker.pushManager.getSubscription()) !== null
    ? 'on'
    : 'off';
}

function publicKey(value: unknown): Uint8Array<ArrayBuffer> {
  if (
    !isObject(value) ||
    typeof value.publicKey !== 'string' ||
    value.publicKey === '' ||
    value.enabled !== true
  ) {
    throw new Error('Tududi push is unavailable.');
  }
  const binary = atob(value.publicKey.replace(/-/g, '+').replace(/_/g, '/'));
  return new Uint8Array(Array.from(binary, (char) => char.charCodeAt(0)));
}

export async function enablePushDevice(
  account: string,
): Promise<PushDeviceState> {
  const supported = capability();
  if (supported !== 'off') return supported;
  const session = sessionGeneration();
  // The prompt must run from the click, before waiting for a worker or server response.
  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
  if (permission !== 'granted') return capability();

  return deviceOperation(async () => {
    if (session !== sessionGeneration()) throw new Error('Account changed.');
    const worker = await registration();
    if (!worker?.active) return 'unavailable';
    const [config, profile] = await Promise.all([
      client.request('/api/push/config'),
      client.request('/api/profile'),
    ]);
    if (!isObject(profile) || profile.uid !== account)
      throw new Error('Account changed.');
    const key = publicKey(config);
    const owner = readBrowserStorage(OWNER_KEY);
    const current = await worker.pushManager.getSubscription();
    const currentKey = new Uint8Array(
      current?.options.applicationServerKey ?? new ArrayBuffer(0),
    );
    const reuse =
      current !== null &&
      owner === account &&
      currentKey.length === key.length &&
      key.every((value, index) => value === currentKey[index]);
    if (!reuse) await current?.unsubscribe();
    const subscription = reuse
      ? current
      : await worker.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
    try {
      if (session !== sessionGeneration()) throw new Error('Account changed.');
      if (!writeBrowserStorage(OWNER_KEY, account))
        throw new Error('Device settings could not be saved.');
      await client.mutate(
        '/api/push/subscriptions',
        'POST',
        subscription.toJSON(),
      );
      return 'on';
    } catch (error) {
      if (!reuse) {
        writeBrowserStorage(OWNER_KEY, null);
        await subscription.unsubscribe().catch(() => undefined);
      }
      throw error;
    }
  });
}

async function clearDevice(
  owner: string,
  removeFromAccount: boolean,
): Promise<void> {
  if (readBrowserStorage(OWNER_KEY) !== owner) return;
  const worker = await registration();
  if (!worker) {
    writeBrowserStorage(OWNER_KEY, null);
    return;
  }
  const subscription = await worker.pushManager.getSubscription();
  if (subscription) {
    const removed = removeFromAccount
      ? client
          .mutate('/api/push/subscriptions', 'DELETE', {
            endpoint: subscription.endpoint,
          })
          .then(
            () => true,
            () => false,
          )
      : Promise.resolve(false);
    const unsubscribed = await subscription.unsubscribe().catch(() => false);
    if (
      !(await removed) &&
      !unsubscribed &&
      (await worker.pushManager.getSubscription()) !== null
    ) {
      throw new Error('Device could not unsubscribe.');
    }
  }
  writeBrowserStorage(OWNER_KEY, null);
  for (const notification of await worker.getNotifications().catch(() => [])) {
    notification.close();
  }
}

export function disablePushDevice(account: string): Promise<void> {
  return deviceOperation(() => clearDevice(account, true));
}

export function clearOtherAccountPush(account: string): Promise<void> {
  return deviceOperation(async () => {
    const owner = readBrowserStorage(OWNER_KEY);
    if (owner !== null && owner !== account) await clearDevice(owner, false);
  });
}
