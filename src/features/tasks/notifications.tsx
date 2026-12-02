import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  enablePushDevice,
  type PushDeviceState,
} from '../../infra/web-push.ts';
import { FeedbackToast } from '../../shared/FeedbackToast.tsx';
import { SubmitButton } from '../../shared/SubmitButton.tsx';
import { notificationPreferencesQuery } from './data/notification-preferences.ts';
import { t } from './messages.ts';
import {
  pushDeviceQuery,
  ReminderFeedback,
  useNotificationChannel,
} from './notification-state.ts';

export function TaskNotifications({
  account,
  children,
}: {
  readonly account: string;
  readonly children: ReactNode;
}) {
  const client = useQueryClient();
  const [prompt, setPrompt] = useState<PushDeviceState | null>(null);
  const [enableError, setEnableError] = useState(false);
  const [enabling, setEnabling] = useState(false);
  const channel = useNotificationChannel(account);
  const dismiss = useCallback(() => {
    setPrompt(null);
    setEnableError(false);
  }, []);

  const offer = useCallback(() => {
    setEnableError(false);
    void Promise.all([
      client.query(pushDeviceQuery(account)),
      client.query(notificationPreferencesQuery(account)),
    ]).then(
      ([device, preferences]) => {
        setPrompt(device === 'on' && preferences.taskReminders ? null : device);
      },
      () => {
        setPrompt('unavailable');
      },
    );
  }, [account, client]);

  useEffect(() => {
    const refresh = () => {
      void client.invalidateQueries({
        queryKey: pushDeviceQuery(account).queryKey,
      });
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    const worker =
      'serviceWorker' in navigator ? navigator.serviceWorker : null;
    worker?.addEventListener('controllerchange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
      worker?.removeEventListener('controllerchange', refresh);
    };
  }, [account, client]);

  async function turnOn() {
    setEnabling(true);
    setEnableError(false);
    try {
      const device = await enablePushDevice(account);
      client.setQueryData(pushDeviceQuery(account).queryKey, device);
      if (device === 'on') {
        await channel.mutateAsync({ channel: 'taskReminders', enabled: true });
        dismiss();
      } else {
        setPrompt(device);
      }
    } catch {
      setEnableError(true);
    } finally {
      setEnabling(false);
    }
  }

  const canEnable = prompt === 'off' || prompt === 'on';
  const message = enableError
    ? t('notifications.enableFailed')
    : canEnable
      ? t('notifications.reminderSavedOffer')
      : prompt === 'blocked'
        ? t('notifications.reminderSavedBlocked')
        : prompt === 'install'
          ? t('notifications.reminderSavedInstall')
          : prompt === 'unavailable'
            ? t('notifications.reminderSavedUnavailable')
            : undefined;

  return (
    <ReminderFeedback value={offer}>
      {children}
      <FeedbackToast
        message={message}
        duration={12000}
        onDismiss={dismiss}
        dismissText={canEnable ? t('notifications.notNow') : undefined}
        action={
          canEnable ? (
            <SubmitButton
              type="button"
              disabled={enabling}
              onClick={() => void turnOn()}
            >
              {t('notifications.turnOn')}
            </SubmitButton>
          ) : undefined
        }
      />
    </ReminderFeedback>
  );
}
